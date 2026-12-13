"""BKG-16 and CAN-11 need real commits, so they use committed_db, not the rollback `db` fixture.

With `db`, every request shares one test transaction, so an uncommitted seat change would
still be visible afterwards and the test could not tell a rollback from a partial commit.
"""

import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import DataError, IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.clock import FixedClock
from app.config import Settings
from app.repositories.constraints import violated_constraint
from app.repositories.models import Booking, Event
from app.services.bookings import book_tickets, cancel_my_booking
from app.services.events import NewEvent, add_seats, create_event
from app.services.registration import register_user


def test_BKG_16_failed_booking_insert_rolls_back_seat_decrement(
    committed_db: sessionmaker[Session], clock: FixedClock
):
    with committed_db() as session:
        event = create_event(
            session,
            clock,
            NewEvent(
                event_code="ROCK-01",
                name="Rock Night",
                venue="City Arena",
                category="concert",
                starts_at=clock.now() + timedelta(days=10),
                ticket_price=Decimal("19.99"),
                seats_available=100,
            ),
        )

    # No such user, so the booking INSERT breaks its foreign key after the seats were taken.
    with committed_db() as session, pytest.raises(IntegrityError) as failure:
        book_tickets(session, clock, uuid.uuid4(), event.id, tickets=2)

    assert violated_constraint(failure.value) == "fk_bookings_user_id_users"
    with committed_db() as session:
        assert session.get(Event, event.id).seats_available == 100
        assert session.scalar(select(func.count()).select_from(Booking)) == 0


def test_BKG_16_failed_booking_leaves_no_open_transaction(
    committed_db: sessionmaker[Session], clock: FixedClock
):
    with committed_db() as session:
        event = create_event(
            session,
            clock,
            NewEvent(
                event_code="ROCK-01",
                name="Rock Night",
                venue="City Arena",
                category="concert",
                starts_at=clock.now() + timedelta(days=10),
                ticket_price=Decimal("19.99"),
                seats_available=100,
            ),
        )

    with committed_db() as session:
        with pytest.raises(IntegrityError):
            book_tickets(session, clock, uuid.uuid4(), event.id, tickets=2)

        # Checked before the session closes: closing would undo the seats and hide the difference.
        assert not session.in_transaction()


MAX_INTEGER = 2_147_483_647  # PostgreSQL INTEGER, the type of seats_available


def test_CAN_11_failed_seat_return_rolls_back_cancel(
    committed_db: sessionmaker[Session], clock: FixedClock, test_settings: Settings
):
    with committed_db() as session:
        user = register_user(
            session, "user@example.com", "correct-horse-battery", test_settings.bcrypt_rounds
        )
        event = create_event(
            session,
            clock,
            NewEvent(
                event_code="FULL-HOUSE",
                name="Full House",
                venue="City Arena",
                category="concert",
                starts_at=clock.now() + timedelta(days=10),
                ticket_price=Decimal("19.99"),
                seats_available=MAX_INTEGER,
            ),
        )
        booking = book_tickets(session, clock, user.id, event.id, tickets=2)
        # One seat added after booking: giving the 2 tickets back would now overflow INTEGER.
        add_seats(session, clock, event.id, seats=1)

    with committed_db() as session, pytest.raises(DataError):
        cancel_my_booking(session, clock, user.id, booking.id)

    with committed_db() as session:
        stored = session.get(Booking, booking.id)
        assert (stored.status, stored.cancelled_at) == ("confirmed", None)
        assert session.get(Event, event.id).seats_available == MAX_INTEGER - 1
