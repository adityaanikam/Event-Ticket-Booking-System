import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.repositories.models import Booking, Event


class BookingRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, booking: Booking) -> Booking:
        self._session.add(booking)
        self._session.flush()
        return booking

    def list_for_user(self, user_id: uuid.UUID) -> list[tuple[Booking, Event]]:
        """The user's bookings, cancelled ones included, newest first (D-35)."""
        query = (
            select(Booking, Event)
            .join(Event, Event.id == Booking.event_id)
            .where(Booking.user_id == user_id)
            .order_by(Booking.booked_at.desc(), Booking.id)
        )
        return [(booking, event) for booking, event in self._session.execute(query)]
