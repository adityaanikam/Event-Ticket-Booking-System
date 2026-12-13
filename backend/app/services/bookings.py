import uuid
from datetime import datetime
from typing import NoReturn

from sqlalchemy.orm import Session

from app.clock import Clock
from app.domain.bookings import (
    BOOKING_CONFIRMED,
    cancel_booking,
    ensure_enough_seats,
    ensure_valid_ticket_count,
    total_price,
)
from app.domain.errors import (
    BookingAlreadyCancelledError,
    BookingNotFoundError,
    ForbiddenError,
    InsufficientSeatsError,
)
from app.domain.events import ensure_not_started
from app.repositories.bookings import BookingRepository
from app.repositories.events import EventRepository
from app.repositories.models import Booking, Event
from app.services.events import existing_event


def book_tickets(
    session: Session, clock: Clock, user_id: uuid.UUID, event_id: uuid.UUID, tickets: int
) -> Booking:
    """Take the seats and record the booking in one transaction (CLAUDE.md, D-36)."""
    now = clock.now()
    ensure_valid_ticket_count(tickets)
    events = EventRepository(session)
    event = events.take_seats(event_id, tickets, now)
    if event is None:
        _raise_why_seats_were_not_taken(events, event_id, tickets, now)
    try:
        booking = BookingRepository(session).add(
            Booking(
                user_id=user_id,
                event_id=event.id,
                tickets=tickets,
                unit_price=event.ticket_price,  # D-38: the price now, kept on the booking
                total_price=total_price(event.ticket_price, tickets),
                booked_at=now,
                status=BOOKING_CONFIRMED,
            )
        )
    except Exception:
        session.rollback()  # the seats are already taken: give them back with the failed insert
        raise
    session.commit()
    return booking


def _raise_why_seats_were_not_taken(
    events: EventRepository, event_id: uuid.UUID, tickets: int, now: datetime
) -> NoReturn:
    """The conditional UPDATE matched no row: report the rule that failed, started first (D-31)."""
    event = existing_event(events, event_id)
    ensure_not_started(event.starts_at, now)
    ensure_enough_seats(tickets, event.seats_available)
    raise InsufficientSeatsError  # seats changed between the UPDATE and this read


def list_my_bookings(session: Session, user_id: uuid.UUID) -> list[tuple[Booking, Event]]:
    return BookingRepository(session).list_for_user(user_id)


def cancel_my_booking(
    session: Session, clock: Clock, user_id: uuid.UUID, booking_id: uuid.UUID
) -> Booking:
    """Mark the booking cancelled, check the event, return the seats: one transaction (D-36)."""
    now = clock.now()
    bookings = BookingRepository(session)
    try:
        booking = bookings.mark_cancelled(booking_id, user_id, now)
        if booking is None:
            _raise_why_booking_was_not_cancelled(bookings, booking_id, user_id)
        events = EventRepository(session)
        event = existing_event(events, booking.event_id)
        # The UPDATE only matched a confirmed booking, so that is the status the rule checks.
        cancellation = cancel_booking(BOOKING_CONFIRMED, booking.tickets, event.starts_at, now)
        events.return_seats(event.id, cancellation.seats_returned)
    except Exception:
        session.rollback()  # a rule failed after the status UPDATE: undo it as well
        raise
    session.commit()
    return booking


def _raise_why_booking_was_not_cancelled(
    bookings: BookingRepository, booking_id: uuid.UUID, user_id: uuid.UUID
) -> NoReturn:
    """The conditional UPDATE matched no row: report the rule that failed."""
    booking = bookings.get(booking_id)
    if booking is None:
        raise BookingNotFoundError
    if booking.user_id != user_id:
        raise ForbiddenError  # D-33: only the owner may cancel, admins included
    raise BookingAlreadyCancelledError  # the only status left that the UPDATE skips
