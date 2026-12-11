"""BKG-16 needs real commits, so it uses committed_db instead of the rollback `db` fixture.

With `db`, every request shares one test transaction, so an uncommitted seat change would
still be visible afterwards and the test could not tell a rollback from a partial commit.
"""

import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.clock import FixedClock
from app.repositories.constraints import violated_constraint
from app.repositories.models import Booking, Event
from app.services.bookings import book_tickets
from app.services.events import NewEvent, create_event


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
