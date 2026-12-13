class EmailTakenError(Exception):
    """Another user is already registered with this email (case-insensitive)."""


class InvalidCredentialsError(Exception):
    """The email is unknown or the password does not match. Callers must not say which."""


class NotAuthenticatedError(Exception):
    """No usable access token: missing, malformed, wrongly signed or expired."""


class ForbiddenError(Exception):
    """The user is authenticated but not allowed to do this."""


class EventCodeTakenError(Exception):
    """Another event already uses this code (compared trimmed and case-insensitively)."""


class InvertedRangeError(Exception):
    """A search range has its lower bound above its upper bound (D-16)."""


class UnsearchableTextError(Exception):
    """A search filter holds a character that stored text can never contain (D-69)."""


class EventNotFoundError(Exception):
    """No event has this id."""


class EventInPastError(Exception):
    """The requested start time is at or before now (D-19)."""


class EventAlreadyStartedError(Exception):
    """The event has started (now >= starts_at), so it can no longer be changed (D-10)."""


class InvalidTicketCountError(Exception):
    """A ticket count must be an integer of at least 1 (D-32)."""


class InsufficientSeatsError(Exception):
    """More tickets were requested than seats are available (D-32)."""


class TotalPriceTooLargeError(Exception):
    """The total price does not fit NUMERIC(10,2) (D-53)."""


class TooManySeatsError(Exception):
    """Adding these seats would take the event past the largest count that can be stored."""


class BookingAlreadyCancelledError(Exception):
    """The booking was cancelled before, so it cannot be cancelled again (CAN-07)."""


class BookingNotFoundError(Exception):
    """No booking has the requested id (CAN-10)."""


class EventHasBookingsError(Exception):
    """An event with any booking, confirmed or cancelled, cannot be deleted (D-26)."""
