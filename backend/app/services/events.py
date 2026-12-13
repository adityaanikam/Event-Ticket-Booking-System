import uuid
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from app.clock import Clock
from app.domain.errors import EventNotFoundError, TooManySeatsError
from app.domain.events import (
    EventFilters,
    ensure_not_started,
    ensure_starts_in_future,
    normalise_category,
    normalise_event_code,
)
from app.repositories.events import EventRepository
from app.repositories.models import Event


@dataclass(frozen=True)
class NewEvent:
    event_code: str
    name: str
    venue: str
    category: str
    starts_at: datetime
    ticket_price: Decimal
    seats_available: int


def create_event(session: Session, clock: Clock, new_event: NewEvent) -> Event:
    now = clock.now()
    ensure_starts_in_future(new_event.starts_at, now)  # D-19
    event = EventRepository(session).add(
        Event(
            event_code=normalise_event_code(new_event.event_code),
            name=new_event.name,
            venue=new_event.venue,
            category=normalise_category(new_event.category),
            starts_at=new_event.starts_at,
            ticket_price=new_event.ticket_price,
            seats_available=new_event.seats_available,
            created_at=now,
        )
    )
    session.commit()
    return event


@dataclass(frozen=True)
class EventChanges:
    """D-22: a full replacement of the editable fields. Seats are not editable here (D-23)."""

    event_code: str
    name: str
    venue: str
    category: str
    starts_at: datetime
    ticket_price: Decimal


def existing_event(events: EventRepository, event_id: uuid.UUID) -> Event:
    event = events.get(event_id)
    if event is None:
        raise EventNotFoundError
    return event


def update_event(
    session: Session, clock: Clock, event_id: uuid.UUID, changes: EventChanges
) -> Event:
    now = clock.now()
    events = EventRepository(session)
    event = existing_event(events, event_id)
    ensure_not_started(event.starts_at, now)  # D-24: started events are frozen
    ensure_starts_in_future(changes.starts_at, now)  # D-25: only to a future time
    events.update(
        event,
        event_code=normalise_event_code(changes.event_code),
        name=changes.name,
        venue=changes.venue,
        category=normalise_category(changes.category),
        starts_at=changes.starts_at,
        ticket_price=changes.ticket_price,
    )
    session.commit()
    return event


def add_seats(session: Session, clock: Clock, event_id: uuid.UUID, seats: int) -> Event:
    now = clock.now()
    events = EventRepository(session)
    event = events.add_seats(event_id, seats, now)
    if event is None:
        # The UPDATE matched no row: work out which of its conditions failed.
        event = existing_event(events, event_id)
        ensure_not_started(event.starts_at, now)  # D-27: no seats once the event has started
        raise TooManySeatsError
    session.commit()
    return event


def delete_event(session: Session, event_id: uuid.UUID) -> None:
    if not EventRepository(session).delete(event_id):
        raise EventNotFoundError
    session.commit()


def list_upcoming_events(session: Session, clock: Clock) -> list[Event]:
    return EventRepository(session).list_upcoming(now=clock.now())


def search_events(session: Session, clock: Clock, filters: EventFilters) -> list[Event]:
    """D-15: search only looks at upcoming events."""
    return EventRepository(session).list_upcoming(now=clock.now(), filters=filters)
