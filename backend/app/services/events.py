from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy.orm import Session

from app.clock import Clock
from app.domain.events import (
    end_of_utc_day,
    normalise_category,
    normalise_event_code,
    start_of_utc_day,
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


def list_upcoming_events(session: Session, clock: Clock) -> list[Event]:
    return EventRepository(session).list_upcoming(now=clock.now())


def search_events(
    session: Session,
    clock: Clock,
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
) -> list[Event]:
    """D-15: search only looks at upcoming events."""
    return EventRepository(session).list_upcoming(
        now=clock.now(),
        name=name,
        venue=venue,
        category=None if category is None else normalise_category(category),
        starts_from=None if date_from is None else start_of_utc_day(date_from),
        starts_before=None if date_to is None else end_of_utc_day(date_to),
        min_price=min_price,
        max_price=max_price,
    )
