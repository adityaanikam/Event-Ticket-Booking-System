import uuid
from dataclasses import fields
from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StrictInt,
    StringConstraints,
)
from sqlalchemy.orm import Session

from app.api.query_params import only_query_parameters
from app.api.security import get_current_user, require_admin
from app.clock import Clock
from app.dependencies import get_clock, get_session
from app.domain.events import EventFilters
from app.repositories.models import Event, User
from app.services.events import (
    EventChanges,
    NewEvent,
    add_seats,
    create_event,
    delete_event,
    list_upcoming_events,
    search_events,
    update_event,
)

router = APIRouter(prefix="/events")

CENT = Decimal("0.01")
NO_NUL = r"^[^\x00]*$"  # PostgreSQL text cannot hold NUL (D-69)


def trimmed_text(max_length: int):
    """Required text, trimmed first, then 1..max_length characters (EVT-06, EVT-14, D-54).
    The maximum lengths match the database columns."""
    return Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=max_length, pattern=NO_NUL
        ),
    ]


def _readable_in_utc(value: datetime) -> datetime:
    # D-67: PostgreSQL would store year 10000, which Python cannot read back.
    try:
        value.astimezone(UTC)
    except OverflowError as error:
        raise ValueError("must not be after year 9999 in UTC") from error
    return value


StartTime = Annotated[AwareDatetime, AfterValidator(_readable_in_utc)]


def _sent_as_string(value: object) -> object:
    if not isinstance(value, str):
        raise ValueError('must be a decimal string, e.g. "19.99"')
    return value


# D-38: money travels as a decimal string, never a JSON number (a float could lose cents).
MoneyString = Annotated[Decimal, BeforeValidator(_sent_as_string)]


class EventUpdateRequest(BaseModel):
    """The editable fields; PUT replaces all of them (D-22)."""

    # D-23: a field that may not be set here (e.g. seats_available) is rejected, not ignored.
    model_config = ConfigDict(extra="forbid")

    event_code: trimmed_text(20)  # D-18
    name: trimmed_text(200)
    venue: trimmed_text(200)
    category: trimmed_text(50)  # D-17
    starts_at: StartTime  # CLAUDE.md: naive datetimes are rejected
    # D-21: free events allowed. EVT-12: whole cents, and it must fit NUMERIC(10,2).
    ticket_price: MoneyString = Field(ge=0, max_digits=10, decimal_places=2)


class EventCreateRequest(EventUpdateRequest):
    """The editable fields plus the initial seats, which only create may set (D-23)."""

    # D-20: 0 is allowed; D-51: at most 100,000. CLAUDE.md: integers are strict.
    seats_available: StrictInt = Field(ge=0, le=100_000)


class AddSeatsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")  # D-52: unknown fields are rejected

    # D-27: 1 to 10,000 per request. CLAUDE.md: integers from the client are strict.
    seats: StrictInt = Field(ge=1, le=10_000)


class EventResponse(BaseModel):
    id: uuid.UUID
    event_code: str
    name: str
    venue: str
    category: str
    starts_at: AwareDatetime
    ticket_price: Decimal  # serialised as an exact decimal string (D-38)
    seats_available: int

    @classmethod
    def of(cls, event: Event) -> "EventResponse":
        return cls(
            id=event.id,
            event_code=event.event_code,
            name=event.name,
            venue=event.venue,
            category=event.category,
            starts_at=event.starts_at.astimezone(UTC),  # EVT-09/API-04: always UTC ("...Z")
            # API-03: always two decimals ("10" -> "10.00"), even before the row is re-read.
            ticket_price=event.ticket_price.quantize(CENT),
            seats_available=event.seats_available,
        )


@router.post("", status_code=status.HTTP_201_CREATED, response_model=EventResponse)
def create(
    request: EventCreateRequest,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
) -> EventResponse:
    event = create_event(session, clock, NewEvent(**request.model_dump()))
    return EventResponse.of(event)


@router.put("/{event_id}", response_model=EventResponse)
def update(
    event_id: uuid.UUID,
    request: EventUpdateRequest,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
) -> EventResponse:
    event = update_event(session, clock, event_id, EventChanges(**request.model_dump()))
    return EventResponse.of(event)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(
    event_id: uuid.UUID,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> Response:
    delete_event(session, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats_to_event(
    event_id: uuid.UUID,
    request: AddSeatsRequest,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
) -> EventResponse:
    return EventResponse.of(add_seats(session, clock, event_id, request.seats))


@router.get(
    "",
    response_model=list[EventResponse],
    dependencies=[Depends(only_query_parameters())],
)
def list_upcoming(
    _user: Annotated[User, Depends(get_current_user)],  # D-09: a valid token is required
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
) -> list[EventResponse]:
    return [EventResponse.of(event) for event in list_upcoming_events(session, clock)]


@router.get(
    "/search",
    response_model=list[EventResponse],
    dependencies=[Depends(only_query_parameters(*(f.name for f in fields(EventFilters))))],
)
def search(
    _user: Annotated[User, Depends(get_current_user)],  # D-09: a valid token is required
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
    filters: Annotated[EventFilters, Depends()],  # each field is an optional query parameter
) -> list[EventResponse]:
    return [EventResponse.of(event) for event in search_events(session, clock, filters)]
