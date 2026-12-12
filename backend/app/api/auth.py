import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, status
from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy.orm import Session

from app.clock import Clock
from app.config import Settings
from app.dependencies import get_app_settings, get_clock, get_session
from app.domain.users import MAX_PASSWORD_BYTES, MIN_PASSWORD_LENGTH, fits_bcrypt
from app.services.authentication import log_in
from app.services.registration import register_user

router = APIRouter(prefix="/auth")

SessionDep = Annotated[Session, Depends(get_session)]


def _at_most_72_bytes(password: str) -> str:
    if not fits_bcrypt(password):
        raise ValueError(f"must be at most {MAX_PASSWORD_BYTES} bytes in UTF-8")
    return password


class RegisterRequest(BaseModel):
    email: EmailStr
    password: Annotated[str, AfterValidator(_at_most_72_bytes)] = Field(
        min_length=MIN_PASSWORD_LENGTH
    )


class UserResponse(BaseModel):
    id: uuid.UUID
    email: str
    is_admin: bool


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")  # D-52: unknown fields are rejected

    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"


@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=UserResponse)
def register(
    request: RegisterRequest,
    session: SessionDep,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> UserResponse:
    user = register_user(
        session,
        email=request.email,
        password=request.password,
        bcrypt_rounds=settings.bcrypt_rounds,
    )
    return UserResponse(id=user.id, email=user.email, is_admin=user.is_admin)


@router.post("/login", response_model=TokenResponse)
def login(
    request: LoginRequest,
    session: SessionDep,
    clock: Annotated[Clock, Depends(get_clock)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> TokenResponse:
    token = log_in(session, clock, settings, email=request.email, password=request.password)
    return TokenResponse(access_token=token)
