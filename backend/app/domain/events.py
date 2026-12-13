from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

from app.domain.errors import (
    EventAlreadyStartedError,
    EventInPastError,
    InvertedRangeError,
    UnsearchableTextError,
)


def normalise_event_code(code: str) -> str:
    """D-18: codes compare case-insensitively, so they are stored trimmed and upper-cased."""
    return code.strip().upper()


def normalise_category(category: str) -> str:
    """D-17: categories are free text, stored trimmed and lower-cased."""
    return category.strip().lower()


def start_of_utc_day(day: date) -> datetime:
    """D-16: date filters are whole days in UTC; `date_from` starts at 00:00 UTC."""
    return datetime.combine(day, time.min, tzinfo=UTC)


def end_of_utc_day(day: date) -> datetime:
    """D-16: `date_to` is inclusive, so the range ends (exclusive) at 00:00 UTC the next day."""
    return start_of_utc_day(day + timedelta(days=1))


def ensure_not_started(starts_at: datetime, now: datetime) -> None:
    """D-10: an event has started once now >= starts_at, including exactly at its start."""
    if now >= starts_at:
        raise EventAlreadyStartedError


def ensure_starts_in_future(starts_at: datetime, now: datetime) -> None:
    """D-19: no start time at or before now (D-10: starting exactly now counts as started)."""
    if starts_at <= now:
        raise EventInPastError


@dataclass(frozen=True)
class EventFilters:
    """Search filters (EVT-30..34). Every field is optional; `None` means "do not filter".

    Fields are compared with `is not None`, never truthiness, so `min_price=0` still filters.
    """

    name: str | None = None
    venue: str | None = None
    category: str | None = None
    date_from: date | None = None
    date_to: date | None = None
    min_price: Decimal | None = None
    max_price: Decimal | None = None

    def __post_init__(self) -> None:
        """D-63: text is trimmed and a blank filter is dropped.
        D-16: an inverted range is rejected rather than silently matching nothing.
        """
        for field in ("name", "venue", "category"):
            text = getattr(self, field)
            if text is not None:
                if "\x00" in text:
                    raise UnsearchableTextError  # D-69: the database cannot hold NUL
                # The dataclass is frozen, so a plain assignment would raise.
                object.__setattr__(self, field, text.strip() or None)
        if _inverted(self.min_price, self.max_price):
            raise InvertedRangeError("min_price is greater than max_price.")
        if _inverted(self.date_from, self.date_to):
            raise InvertedRangeError("date_from is after date_to.")

    @property
    def category_key(self) -> str | None:
        """D-17: compare against the stored, normalised form."""
        return None if self.category is None else normalise_category(self.category)

    @property
    def starts_from(self) -> datetime | None:
        """D-16: inclusive lower bound on starts_at."""
        return None if self.date_from is None else start_of_utc_day(self.date_from)

    @property
    def starts_before(self) -> datetime | None:
        """D-16: exclusive upper bound on starts_at."""
        # D-70: the last calendar day has no next day, and nothing can start after it.
        if self.date_to is None or self.date_to == date.max:
            return None
        return end_of_utc_day(self.date_to)


def _inverted[T: (Decimal, date)](lower: T | None, upper: T | None) -> bool:
    """Equal bounds are a valid one-value range; a missing bound never inverts."""
    return lower is not None and upper is not None and lower > upper
