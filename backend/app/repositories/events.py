from datetime import datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.domain.errors import EventCodeTakenError
from app.repositories.models import UNIQUE_EVENT_CODE, Event


class EventRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, event: Event) -> Event:
        """Insert an event. The unique event_code constraint decides duplicates, even in races."""
        try:
            with self._session.begin_nested():
                self._session.add(event)
        except IntegrityError as error:
            if _violated_constraint(error) == UNIQUE_EVENT_CODE:
                raise EventCodeTakenError from error
            raise
        return event

    def list_upcoming(
        self,
        now: datetime,
        name: str | None = None,
        venue: str | None = None,
        category: str | None = None,
        starts_from: datetime | None = None,
        starts_before: datetime | None = None,
        min_price: Decimal | None = None,
        max_price: Decimal | None = None,
    ) -> list[Event]:
        """Events that have not started (D-10: an event starting exactly now has started).

        `name` and `venue` keep events containing the text, ignoring case (D-14);
        `category` must match exactly. `starts_from` is inclusive, `starts_before` exclusive.
        Price bounds are inclusive.
        """
        query = select(Event).where(Event.starts_at > now)
        if name is not None:
            query = query.where(Event.name.ilike(f"%{name}%"))
        if venue is not None:
            query = query.where(Event.venue.ilike(f"%{venue}%"))
        if category is not None:
            query = query.where(Event.category == category)
        if starts_from is not None:
            query = query.where(Event.starts_at >= starts_from)
        if starts_before is not None:
            query = query.where(Event.starts_at < starts_before)
        if min_price is not None:
            query = query.where(Event.ticket_price >= min_price)
        if max_price is not None:
            query = query.where(Event.ticket_price <= max_price)
        return list(self._session.scalars(query.order_by(Event.starts_at, Event.id)))


def _violated_constraint(error: IntegrityError) -> str | None:
    diagnostics = getattr(error.orig, "diag", None)
    return getattr(diagnostics, "constraint_name", None)
