import pytest

from app.domain.bookings import ensure_valid_ticket_count
from app.domain.errors import InvalidTicketCountError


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
