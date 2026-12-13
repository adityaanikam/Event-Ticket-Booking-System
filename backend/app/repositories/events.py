import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.domain.errors import EventCodeTakenError, EventHasBookingsError
from app.domain.events import EventFilters
from app.repositories.constraints import violated_constraint
from app.repositories.models import EVENT_HAS_BOOKINGS_FK, UNIQUE_EVENT_CODE, Event

NO_FILTERS = EventFilters()  # frozen, so one shared instance is safe as a default
MAX_INTEGER = 2_147_483_647  # PostgreSQL INTEGER, the type of seats_available


class EventRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, event: Event) -> Event:
        """Insert an event. The unique event_code constraint decides duplicates, even in races."""
        with self._unique_event_code():
            self._session.add(event)
        return event

    def get(self, event_id: uuid.UUID) -> Event | None:
        return self._session.get(Event, event_id)

    def update(self, event: Event, **values: object) -> Event:
        """Change an event in place; the unique event_code constraint decides clashes.

        Values are set inside the savepoint, so a rejected change is expired from the session.
        """
        with self._unique_event_code():
            for field, value in values.items():
                setattr(event, field, value)
        return event

    def add_seats(self, event_id: uuid.UUID, seats: int, now: datetime) -> Event | None:
        """One atomic UPDATE, so concurrent bookings and additions never lose an update (D-36).

        Returns None if no event has this id, the event has started (D-10: now >= starts_at)
        or the new count would not fit the column.
        """
        statement = (
            update(Event)
            .where(
                Event.id == event_id,
                Event.starts_at > now,
                Event.seats_available <= MAX_INTEGER - seats,
            )
            .values(seats_available=Event.seats_available + seats)
            .returning(Event)
        )
        return self._session.scalars(statement).one_or_none()

    def take_seats(self, event_id: uuid.UUID, tickets: int, now: datetime) -> Event | None:
        """One atomic conditional UPDATE, so concurrent bookings can never oversell (D-36).

        Returns None if the event is unknown, has started, or has fewer seats than requested.
        """
        if tickets > MAX_INTEGER:
            return None  # no event can hold that many, and PostgreSQL cannot compare it
        statement = (
            update(Event)
            .where(
                Event.id == event_id,
                Event.seats_available >= tickets,
                Event.starts_at > now,
            )
            .values(seats_available=Event.seats_available - tickets)
            .returning(Event)
        )
        return self._session.scalars(statement).one_or_none()

    def return_seats(self, event_id: uuid.UUID, seats: int) -> None:
        statement = (
            update(Event)
            .where(Event.id == event_id)
            .values(seats_available=Event.seats_available + seats)
        )
        self._session.execute(statement)

    def delete(self, event_id: uuid.UUID) -> bool:
        """True if an event was deleted, False if no event has this id.

        The bookings foreign key (ON DELETE RESTRICT) decides whether bookings block it (D-26).
        """
        statement = delete(Event).where(Event.id == event_id).returning(Event.id)
        try:
            with self._session.begin_nested():
                return self._session.scalars(statement).one_or_none() is not None
        except IntegrityError as error:
            if violated_constraint(error) == EVENT_HAS_BOOKINGS_FK:
                raise EventHasBookingsError from error
            raise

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


    @contextmanager
    def _unique_event_code(self) -> Iterator[None]:
        try:
            with self._session.begin_nested():
                yield
        except IntegrityError as error:
            if violated_constraint(error) == UNIQUE_EVENT_CODE:
                raise EventCodeTakenError from error
            raise
