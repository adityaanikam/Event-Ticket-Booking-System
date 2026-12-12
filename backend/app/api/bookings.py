import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StrictInt
from sqlalchemy.orm import Session

from app.api.query_params import only_query_parameters
from app.api.security import get_current_user
from app.clock import Clock
from app.dependencies import get_clock, get_session
from app.repositories.models import Booking, Event, User
from app.services.bookings import book_tickets, cancel_my_booking, list_my_bookings

router = APIRouter()


class BookingRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")  # D-52: unknown fields are rejected

    tickets: StrictInt = Field(ge=1)  # D-32; CLAUDE.md: integers from the client are strict


class BookingResponse(BaseModel):
    id: uuid.UUID
    tickets: int
    unit_price: Decimal  # serialised as an exact decimal string (D-38)
    total_price: Decimal
    booked_at: AwareDatetime
    status: str

    @classmethod
    def of(cls, booking: Booking) -> "BookingResponse":
        return cls(
            id=booking.id,
            tickets=booking.tickets,
            unit_price=booking.unit_price,
            total_price=booking.total_price,
            booked_at=booking.booked_at,
            status=booking.status,
        )


class CancelledBookingResponse(BookingResponse):
    """D-34: a successful cancel returns the updated booking."""

    cancelled_at: AwareDatetime

    @classmethod
    def of(cls, booking: Booking) -> "CancelledBookingResponse":
        return cls(**BookingResponse.of(booking).model_dump(), cancelled_at=booking.cancelled_at)


class BookedEventSummary(BaseModel):
    """D-40: the event is nested in each booking item (BKG-32)."""

    id: uuid.UUID
    event_code: str
    name: str
    venue: str
    starts_at: AwareDatetime

    @classmethod
    def of(cls, event: Event) -> "BookedEventSummary":
        return cls(
            id=event.id,
            event_code=event.event_code,
            name=event.name,
            venue=event.venue,
            starts_at=event.starts_at,
        )


class MyBookingResponse(BookingResponse):
    event: BookedEventSummary


@router.post(
    "/events/{event_id}/book",
    status_code=status.HTTP_201_CREATED,
    response_model=BookingResponse,
)
def book(
    event_id: uuid.UUID,
    request: BookingRequest,
    user: Annotated[User, Depends(get_current_user)],  # any signed-in user, admins too (D-28)
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
) -> BookingResponse:
    booking = book_tickets(session, clock, user.id, event_id, request.tickets)
    return BookingResponse.of(booking)


@router.get(
    "/bookings/me",
    response_model=list[MyBookingResponse],
    dependencies=[Depends(only_query_parameters())],
)
def my_bookings(
    user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
) -> list[MyBookingResponse]:
    return [
        MyBookingResponse(
            **BookingResponse.of(booking).model_dump(), event=BookedEventSummary.of(event)
        )
        for booking, event in list_my_bookings(session, user.id)
    ]


@router.post("/bookings/{booking_id}/cancel", response_model=CancelledBookingResponse)
def cancel(
    booking_id: uuid.UUID,
    user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
) -> CancelledBookingResponse:
    return CancelledBookingResponse.of(cancel_my_booking(session, clock, user.id, booking_id))
