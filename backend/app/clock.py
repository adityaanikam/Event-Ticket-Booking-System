from datetime import UTC, datetime, timedelta
from typing import Protocol


class Clock(Protocol):
    """The only source of "now" for services. Always returns a timezone-aware UTC datetime."""

    def now(self) -> datetime: ...


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(UTC)


class FixedClock:
    """A clock that stands still until a test moves it forward."""

    def __init__(self, now: datetime) -> None:
        self._now = _as_utc(now)

    def now(self) -> datetime:
        return self._now

    def advance(self, delta: timedelta) -> None:
        if delta < timedelta(0):
            raise ValueError("FixedClock can only move forward")
        self._now += delta


def _as_utc(moment: datetime) -> datetime:
    if moment.tzinfo is None or moment.utcoffset() is None:
        raise ValueError("Clock times must be timezone-aware")
    return moment.astimezone(UTC)
