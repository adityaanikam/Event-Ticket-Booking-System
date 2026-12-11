from datetime import UTC, datetime, timedelta, timezone

import pytest

from app.clock import FixedClock, SystemClock


def test_system_clock_returns_timezone_aware_utc_time():
    now = SystemClock().now()

    assert now.utcoffset() == timedelta(0)


def test_fixed_clock_returns_the_time_it_was_given():
    moment = datetime(2026, 6, 1, 12, 0, tzinfo=UTC)

    assert FixedClock(moment).now() == moment


def test_fixed_clock_normalises_other_offsets_to_utc():
    moment = datetime(2026, 6, 1, 17, 30, tzinfo=timezone(timedelta(hours=5, minutes=30)))

    now = FixedClock(moment).now()

    assert now == datetime(2026, 6, 1, 12, 0, tzinfo=UTC)
    assert now.tzinfo == UTC


def test_fixed_clock_rejects_naive_datetime():
    with pytest.raises(ValueError):
        FixedClock(datetime(2026, 6, 1, 12, 0))


def test_fixed_clock_moves_forward_when_advanced():
    clock = FixedClock(datetime(2026, 6, 1, 12, 0, tzinfo=UTC))

    clock.advance(timedelta(minutes=90))

    assert clock.now() == datetime(2026, 6, 1, 13, 30, tzinfo=UTC)


def test_fixed_clock_cannot_move_backwards():
    clock = FixedClock(datetime(2026, 6, 1, 12, 0, tzinfo=UTC))

    with pytest.raises(ValueError):
        clock.advance(timedelta(seconds=-1))

    assert clock.now() == datetime(2026, 6, 1, 12, 0, tzinfo=UTC)
