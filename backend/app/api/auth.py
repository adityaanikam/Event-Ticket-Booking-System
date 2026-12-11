import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.dependencies import get_session
from app.domain.users import MIN_PASSWORD_LENGTH
from app.services.registration import register_user

router = APIRouter(prefix="/auth")


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=MIN_PASSWORD_LENGTH)


class UserResponse(BaseModel):
    id: uuid.UUID
    email: str
    is_admin: bool


@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=UserResponse)
def register(
    request: RegisterRequest, session: Annotated[Session, Depends(get_session)]
) -> UserResponse:
    user = register_user(session, email=request.email, password=request.password)
    return UserResponse(id=user.id, email=user.email, is_admin=user.is_admin)
