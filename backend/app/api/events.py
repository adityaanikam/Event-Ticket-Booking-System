import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import AwareDatetime, BaseModel, StrictInt
from sqlalchemy.orm import Session

from app.api.security import require_admin
from app.clock import Clock
from app.dependencies import get_clock, get_session
from app.repositories.models import Event, User
from app.services.events import NewEvent, create_event

router = APIRouter(prefix="/events")


class EventCreateRequest(BaseModel):
    event_code: str
    name: str
    venue: str
    category: str
    starts_at: AwareDatetime  # CLAUDE.md: naive datetimes are rejected
    ticket_price: Decimal
    seats_available: StrictInt  # CLAUDE.md: integers from the client are strict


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
            starts_at=event.starts_at,
            ticket_price=event.ticket_price,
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
