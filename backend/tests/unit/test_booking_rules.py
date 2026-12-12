from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.domain.bookings import (
    cancel_booking,
    ensure_enough_seats,
    ensure_valid_ticket_count,
    total_price,
)
from app.domain.errors import (
    BookingAlreadyCancelledError,
    EventAlreadyStartedError,
    InsufficientSeatsError,
    InvalidTicketCountError,
)
from app.domain.events import ensure_not_started

STARTS_AT = datetime(2026, 7, 1, 18, 30, tzinfo=UTC)


@pytest.mark.parametrize("tickets", [0, -1], ids=["zero", "negative"])
def test_BKG_06_zero_or_negative_tickets_are_rejected(tickets):
    with pytest.raises(InvalidTicketCountError):
        ensure_valid_ticket_count(tickets)


@pytest.mark.parametrize("tickets", [1.5, True], ids=["fraction", "boolean"])
def test_BKG_07_non_integer_tickets_are_rejected(tickets):
    # bool is a subclass of int in Python, so True would pass a plain isinstance(x, int) check.
    with pytest.raises(InvalidTicketCountError):
        ensure_valid_ticket_count(tickets)


@pytest.mark.parametrize("tickets", [1, 500])
def test_BKG_06_positive_integer_tickets_are_accepted(tickets):
    ensure_valid_ticket_count(tickets)


@pytest.mark.parametrize(
    ("tickets", "seats_available"),
    [(51, 50), (1, 0)],
    ids=["one_more_than_available", "sold_out"],
)
def test_BKG_08_more_tickets_than_available_is_rejected(tickets, seats_available):
    with pytest.raises(InsufficientSeatsError):
        ensure_enough_seats(tickets, seats_available)


@pytest.mark.parametrize(
    ("tickets", "seats_available"),
    [(50, 50), (1, 50)],
    ids=["all_remaining_seats", "fewer_than_available"],
)
def test_BKG_09_tickets_up_to_seats_available_are_accepted(tickets, seats_available):
    ensure_enough_seats(tickets, seats_available)


def test_BKG_11_started_event_is_not_bookable():
    # D-10: an event has started once now >= starts_at, so exactly at its start is too late.
    with pytest.raises(EventAlreadyStartedError):
        ensure_not_started(STARTS_AT, now=STARTS_AT)


def test_BKG_11_event_one_second_before_start_is_bookable():
    ensure_not_started(STARTS_AT, now=STARTS_AT - timedelta(seconds=1))


@pytest.mark.parametrize(
    ("unit_price", "tickets", "expected"),
    [
        pytest.param("19.99", 3, "59.97", id="requirement_example"),
        pytest.param("0.10", 3, "0.30", id="float_would_give_0.30000000000000004"),
        pytest.param("0.00", 5, "0.00", id="free_event"),
        pytest.param("25.00", 1, "25.00", id="single_ticket"),
    ],
)
def test_BKG_04_total_price_is_price_times_tickets_exactly(unit_price, tickets, expected):
    total = total_price(Decimal(unit_price), tickets)

    assert isinstance(total, Decimal)
    assert str(total) == expected  # exact value and two decimal places (D-38)


ONE_SECOND_BEFORE_START = STARTS_AT - timedelta(seconds=1)


def test_CAN_01_confirmed_booking_before_start_can_be_cancelled():
    cancellation = cancel_booking("confirmed", 3, STARTS_AT, now=ONE_SECOND_BEFORE_START)

    assert cancellation.status == "cancelled"


def test_CAN_02_cancellation_is_stamped_with_now():
    cancellation = cancel_booking("confirmed", 3, STARTS_AT, now=ONE_SECOND_BEFORE_START)

    assert cancellation.cancelled_at == ONE_SECOND_BEFORE_START


def test_CAN_03_cancellation_returns_the_booked_tickets():
    cancellation = cancel_booking("confirmed", 3, STARTS_AT, now=ONE_SECOND_BEFORE_START)

    assert cancellation.seats_returned == 3


def test_CAN_07_cancelling_an_already_cancelled_booking_is_rejected():
    with pytest.raises(BookingAlreadyCancelledError):
        cancel_booking("cancelled", 3, STARTS_AT, now=ONE_SECOND_BEFORE_START)


def test_CAN_09_cancelling_exactly_at_start_time_is_rejected():
    with pytest.raises(EventAlreadyStartedError):
        cancel_booking("confirmed", 3, STARTS_AT, now=STARTS_AT)


def test_CAN_09_cancelling_one_second_before_start_is_allowed():
    cancellation = cancel_booking("confirmed", 3, STARTS_AT, now=ONE_SECOND_BEFORE_START)

    assert cancellation.status == "cancelled"
