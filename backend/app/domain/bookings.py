from app.domain.errors import InvalidTicketCountError

MIN_TICKETS = 1


def ensure_valid_ticket_count(tickets: int) -> None:
    """D-32: a ticket count is an integer of at least 1.

    bool is checked by exact type because True and False are ints in Python.
    """
    if type(tickets) is not int or tickets < MIN_TICKETS:
        raise InvalidTicketCountError
