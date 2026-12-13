from datetime import timedelta

from sqlalchemy.orm import Session

from app.clock import Clock
from app.config import Settings
from app.domain.errors import InvalidCredentialsError, NotAuthenticatedError
from app.repositories.models import User
from app.repositories.users import UserRepository
from app.services.passwords import dummy_password_hash, verify_password
from app.services.tokens import create_access_token, decode_access_token


def log_in(session: Session, clock: Clock, settings: Settings, email: str, password: str) -> str:
    """Returns a signed access token for valid credentials."""
    user = UserRepository(session).find_by_email(email)
    password_hash = user.password_hash if user else dummy_password_hash(settings.bcrypt_rounds)
    if not verify_password(password, password_hash) or user is None:
        raise InvalidCredentialsError
    return create_access_token(
        user,
        now=clock.now(),
        secret=settings.jwt_secret.get_secret_value(),
        lifetime=timedelta(minutes=settings.access_token_minutes),
    )


def authenticate(session: Session, clock: Clock, settings: Settings, token: str) -> User:
    """Returns the user a valid access token belongs to. The user must still exist."""
    claims = decode_access_token(
        token, now=clock.now(), secret=settings.jwt_secret.get_secret_value()
    )
    user = UserRepository(session).get(claims.user_id)
    if user is None:
        raise NotAuthenticatedError
    return user
