from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from app.domain.errors import (
    BookingAlreadyCancelledError,
    InsufficientSeatsError,
    InvalidTicketCountError,
    TotalPriceTooLargeError,
)
from app.domain.events import ensure_not_started

MIN_TICKETS = 1
MAX_TOTAL_PRICE = Decimal("99999999.99")  # the largest NUMERIC(10,2) (D-53)
BOOKING_CONFIRMED = "confirmed"
BOOKING_CANCELLED = "cancelled"


def ensure_valid_ticket_count(tickets: int) -> None:
    """D-32: a ticket count is an integer of at least 1.

    bool is checked by exact type because True and False are ints in Python.
    """
    if type(tickets) is not int or tickets < MIN_TICKETS:
        raise InvalidTicketCountError


def ensure_enough_seats(tickets: int, seats_available: int) -> None:
    """D-32: a booking may take every remaining seat, but never more."""
    if tickets > seats_available:
        raise InsufficientSeatsError


def total_price(unit_price: Decimal, tickets: int) -> Decimal:
    """D-38: exact Decimal arithmetic; the result keeps the unit price's two decimal places."""
    total = unit_price * tickets
    if total > MAX_TOTAL_PRICE:
        raise TotalPriceTooLargeError
    return total


@dataclass(frozen=True)
class Cancellation:
    status: str
    cancelled_at: datetime
    seats_returned: int


def cancel_booking(status: str, tickets: int, starts_at: datetime, now: datetime) -> Cancellation:
    """D-34: the booking becomes cancelled at the clock's now; D-36: its tickets go back."""
    if status == BOOKING_CANCELLED:
        raise BookingAlreadyCancelledError
    ensure_not_started(starts_at, now)  # D-10: no cancelling once now >= starts_at
    return Cancellation(status=BOOKING_CANCELLED, cancelled_at=now, seats_returned=tickets)
