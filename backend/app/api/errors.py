from collections.abc import Callable

from fastapi import FastAPI, Request, status
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.domain.errors import (
    BookingAlreadyCancelledError,
    BookingNotFoundError,
    EmailTakenError,
    EventAlreadyStartedError,
    EventCodeTakenError,
    EventHasBookingsError,
    EventInPastError,
    EventNotFoundError,
    ForbiddenError,
    InsufficientSeatsError,
    InvalidCredentialsError,
    InvertedRangeError,
    NotAuthenticatedError,
    TooManySeatsError,
    TotalPriceTooLargeError,
    UnsearchableTextError,
)

# Errors whose response never depends on the request: (status, code, message), as in decisions.md.
SIMPLE_ERRORS: dict[type[Exception], tuple[int, str, str]] = {
    EmailTakenError: (
        status.HTTP_409_CONFLICT, "EMAIL_TAKEN", "An account with this email already exists."
    ),
    EventCodeTakenError: (
        status.HTTP_409_CONFLICT, "EVENT_CODE_TAKEN", "An event with this code already exists."
    ),
    EventHasBookingsError: (
        status.HTTP_409_CONFLICT,
        "EVENT_HAS_BOOKINGS",
        "The event has bookings and cannot be deleted.",
    ),
    EventAlreadyStartedError: (
        status.HTTP_409_CONFLICT, "EVENT_ALREADY_STARTED", "The event has already started."
    ),
    EventInPastError: (
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "EVENT_IN_PAST",
        "The event must start in the future.",
    ),
    EventNotFoundError: (status.HTTP_404_NOT_FOUND, "NOT_FOUND", "Event not found."),
    BookingNotFoundError: (status.HTTP_404_NOT_FOUND, "NOT_FOUND", "Booking not found."),
    BookingAlreadyCancelledError: (
        status.HTTP_409_CONFLICT, "BOOKING_ALREADY_CANCELLED", "The booking is already cancelled."
    ),
    InsufficientSeatsError: (
        status.HTTP_409_CONFLICT, "INSUFFICIENT_SEATS", "Not enough seats are available."
    ),
    TotalPriceTooLargeError: (
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "VALIDATION_ERROR",
        "The total price is too large. Book fewer tickets.",
    ),
    TooManySeatsError: (
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "VALIDATION_ERROR",
        "The event cannot hold that many seats.",
    ),
    UnsearchableTextError: (
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "VALIDATION_ERROR",
        "A search filter contains a character that cannot be searched for.",
    ),
    # One message for unknown email and wrong password, so neither is revealed (AUTH-11).
    InvalidCredentialsError: (
        status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS", "Invalid email or password."
    ),
    NotAuthenticatedError: (
        status.HTTP_401_UNAUTHORIZED, "UNAUTHORIZED", "A valid access token is required."
    ),
    ForbiddenError: (status.HTTP_403_FORBIDDEN, "FORBIDDEN", "You are not allowed to do this."),
}

# Errors the framework raises itself (no route, wrong method), in the standard shape (API-01).
FRAMEWORK_ERRORS: dict[int, tuple[str, str]] = {
    status.HTTP_404_NOT_FOUND: ("NOT_FOUND", "Not found."),
    status.HTTP_405_METHOD_NOT_ALLOWED: ("METHOD_NOT_ALLOWED", "Method not allowed."),
}


def error_response(status_code: int, code: str, message: str) -> JSONResponse:
    body = {"error": {"code": code, "message": message}}
    return JSONResponse(status_code=status_code, content=body)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    def validation_failed(_: Request, error: RequestValidationError) -> JSONResponse:
        return error_response(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "VALIDATION_ERROR", _describe(error)
        )

    @app.exception_handler(InvertedRangeError)
    def inverted_range(_: Request, error: InvertedRangeError) -> JSONResponse:
        # The message names the fields only, never the submitted values.
        return error_response(status.HTTP_422_UNPROCESSABLE_CONTENT, "VALIDATION_ERROR", str(error))

    for error_type, (status_code, code, message) in SIMPLE_ERRORS.items():
        app.add_exception_handler(error_type, _fixed_response(status_code, code, message))

    @app.exception_handler(StarletteHTTPException)
    async def framework_error(request: Request, error: StarletteHTTPException) -> Response:
        if error.status_code not in FRAMEWORK_ERRORS:
            return await http_exception_handler(request, error)
        code, message = FRAMEWORK_ERRORS[error.status_code]
        return error_response(error.status_code, code, message)

    @app.exception_handler(Exception)
    def unexpected_error(_: Request, __: Exception) -> JSONResponse:
        # API-02: a fixed message, so no stack trace, SQL, token or hash reaches the client.
        return error_response(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "INTERNAL_ERROR",
            "Something went wrong. Please try again later.",
        )


def _fixed_response(
    status_code: int, code: str, message: str
) -> Callable[[Request, Exception], JSONResponse]:
    def handle(_: Request, __: Exception) -> JSONResponse:
        return error_response(status_code, code, message)

    return handle


def _describe(error: RequestValidationError) -> str:
    """Field and reason only. Submitted values (possibly a password) are never echoed."""
    return "; ".join(
        f"{'.'.join(str(part) for part in detail['loc'])}: {detail['msg']}"
        for detail in error.errors()
    )
