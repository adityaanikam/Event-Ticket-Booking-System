from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.domain.errors import (
    EmailTakenError,
    EventAlreadyStartedError,
    EventCodeTakenError,
    EventInPastError,
    EventNotFoundError,
    ForbiddenError,
    InsufficientSeatsError,
    InvalidCredentialsError,
    InvertedRangeError,
    NotAuthenticatedError,
)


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

    @app.exception_handler(EmailTakenError)
    def email_taken(_: Request, __: EmailTakenError) -> JSONResponse:
        return error_response(
            status.HTTP_409_CONFLICT, "EMAIL_TAKEN", "An account with this email already exists."
        )

    @app.exception_handler(EventCodeTakenError)
    def event_code_taken(_: Request, __: EventCodeTakenError) -> JSONResponse:
        return error_response(
            status.HTTP_409_CONFLICT, "EVENT_CODE_TAKEN", "An event with this code already exists."
        )

    @app.exception_handler(EventAlreadyStartedError)
    def event_already_started(_: Request, __: EventAlreadyStartedError) -> JSONResponse:
        return error_response(
            status.HTTP_409_CONFLICT, "EVENT_ALREADY_STARTED", "The event has already started."
        )

    @app.exception_handler(EventInPastError)
    def event_in_past(_: Request, __: EventInPastError) -> JSONResponse:
        return error_response(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "EVENT_IN_PAST",
            "The event must start in the future.",
        )

    @app.exception_handler(EventNotFoundError)
    def event_not_found(_: Request, __: EventNotFoundError) -> JSONResponse:
        return error_response(status.HTTP_404_NOT_FOUND, "NOT_FOUND", "Event not found.")

    @app.exception_handler(InsufficientSeatsError)
    def insufficient_seats(_: Request, __: InsufficientSeatsError) -> JSONResponse:
        return error_response(
            status.HTTP_409_CONFLICT, "INSUFFICIENT_SEATS", "Not enough seats are available."
        )

    @app.exception_handler(InvalidCredentialsError)
    def invalid_credentials(_: Request, __: InvalidCredentialsError) -> JSONResponse:
        # One message for unknown email and wrong password, so neither is revealed (AUTH-11).
        return error_response(
            status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS", "Invalid email or password."
        )

    @app.exception_handler(NotAuthenticatedError)
    def not_authenticated(_: Request, __: NotAuthenticatedError) -> JSONResponse:
        return error_response(
            status.HTTP_401_UNAUTHORIZED, "UNAUTHORIZED", "A valid access token is required."
        )

    @app.exception_handler(ForbiddenError)
    def forbidden(_: Request, __: ForbiddenError) -> JSONResponse:
        return error_response(
            status.HTTP_403_FORBIDDEN, "FORBIDDEN", "You are not allowed to do this."
        )


def _describe(error: RequestValidationError) -> str:
    """Field and reason only. Submitted values (possibly a password) are never echoed."""
    return "; ".join(
        f"{'.'.join(str(part) for part in detail['loc'])}: {detail['msg']}"
        for detail in error.errors()
    )
