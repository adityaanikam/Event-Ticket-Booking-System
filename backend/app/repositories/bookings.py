import uuid
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.domain.bookings import BOOKING_CANCELLED, BOOKING_CONFIRMED
from app.repositories.models import Booking, Event


class BookingRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, booking: Booking) -> Booking:
        self._session.add(booking)
        self._session.flush()
        return booking

    def get(self, booking_id: uuid.UUID) -> Booking | None:
        return self._session.get(Booking, booking_id)

    def mark_cancelled(
        self, booking_id: uuid.UUID, user_id: uuid.UUID, now: datetime
    ) -> Booking | None:
        """One atomic conditional UPDATE, so concurrent cancels can only succeed once (D-36).

        Returns None if the booking is unknown, someone else's, or not confirmed.
        """
        statement = (
            update(Booking)
            .where(
                Booking.id == booking_id,
                Booking.user_id == user_id,
                Booking.status == BOOKING_CONFIRMED,
            )
            .values(status=BOOKING_CANCELLED, cancelled_at=now)
            .returning(Booking)
        )
        return self._session.scalars(statement).one_or_none()

    def list_for_user(self, user_id: uuid.UUID) -> list[tuple[Booking, Event]]:
        """The user's bookings, cancelled ones included, newest first (D-35)."""
        query = (
            select(Booking, Event)
            .join(Event, Event.id == Booking.event_id)
            .where(Booking.user_id == user_id)
            .order_by(Booking.booked_at.desc(), Booking.id)
        )
        return [(booking, event) for booking, event in self._session.execute(query)]
