from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from app.domain.errors import EmailTakenError


def error_response(status_code: int, code: str, message: str) -> JSONResponse:
    body = {"error": {"code": code, "message": message}}
    return JSONResponse(status_code=status_code, content=body)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(EmailTakenError)
    def email_taken(_: Request, __: EmailTakenError) -> JSONResponse:
        return error_response(
            status.HTTP_409_CONFLICT, "EMAIL_TAKEN", "An account with this email already exists."
        )
