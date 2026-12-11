from datetime import UTC, datetime, timedelta

import pytest

from app.domain.errors import EventInPastError
from app.domain.events import ensure_starts_in_future

NOW = datetime(2026, 6, 1, 12, 0, tzinfo=UTC)


@pytest.mark.parametrize(
    "offset",
    [
        pytest.param(timedelta(0), id="exactly_now"),
        pytest.param(timedelta(microseconds=-1), id="just_before_now"),
    ],
)
def test_EVT_10_event_cannot_be_scheduled_in_the_past(offset):
    with pytest.raises(EventInPastError):
        ensure_starts_in_future(NOW + offset, NOW)


def test_EVT_10_event_just_after_now_is_allowed():
    ensure_starts_in_future(NOW + timedelta(microseconds=1), NOW)
