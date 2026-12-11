from datetime import datetime

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.domain.errors import EventCodeTakenError
from app.domain.events import EventFilters
from app.repositories.models import UNIQUE_EVENT_CODE, Event

NO_FILTERS = EventFilters()  # frozen, so one shared instance is safe as a default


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

    def list_upcoming(self, now: datetime, filters: EventFilters = NO_FILTERS) -> list[Event]:
        """Events that have not started (D-10: an event starting exactly now has started).

        `name` and `venue` keep events containing the text, ignoring case (D-14);
        `category` must match exactly. Date bounds come from the filters (D-16);
        price bounds are inclusive.
        """
        query = select(Event).where(Event.starts_at > now)
        # autoescape: % and _ (and the escape character) in user text match literally (EVT-41).
        if filters.name is not None:
            query = query.where(Event.name.icontains(filters.name, autoescape=True))
        if filters.venue is not None:
            query = query.where(Event.venue.icontains(filters.venue, autoescape=True))
        if filters.category_key is not None:
            query = query.where(Event.category == filters.category_key)
        if filters.starts_from is not None:
            query = query.where(Event.starts_at >= filters.starts_from)
        if filters.starts_before is not None:
            query = query.where(Event.starts_at < filters.starts_before)
        if filters.min_price is not None:
            query = query.where(Event.ticket_price >= filters.min_price)
        if filters.max_price is not None:
            query = query.where(Event.ticket_price <= filters.max_price)
        return list(self._session.scalars(query.order_by(Event.starts_at, Event.id)))


def _violated_constraint(error: IntegrityError) -> str | None:
    diagnostics = getattr(error.orig, "diag", None)
    return getattr(diagnostics, "constraint_name", None)
