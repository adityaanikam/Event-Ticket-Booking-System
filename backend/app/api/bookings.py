import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import AwareDatetime, BaseModel, Field, StrictInt
from sqlalchemy.orm import Session

from app.api.security import get_current_user
from app.clock import Clock
from app.dependencies import get_clock, get_session
from app.repositories.models import Booking, User
from app.services.bookings import book_tickets

router = APIRouter()


class BookingRequest(BaseModel):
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
