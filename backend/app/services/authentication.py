from datetime import timedelta

from sqlalchemy.orm import Session

from app.clock import Clock
from app.config import Settings
from app.domain.errors import InvalidCredentialsError
from app.repositories.users import UserRepository
from app.services.passwords import verify_password
from app.services.tokens import create_access_token


def log_in(session: Session, clock: Clock, settings: Settings, email: str, password: str) -> str:
    """Returns a signed access token for valid credentials."""
    user = UserRepository(session).find_by_email(email)
    if user is None or not verify_password(password, user.password_hash):
        raise InvalidCredentialsError
    return create_access_token(
        user,
        now=clock.now(),
        secret=settings.jwt_secret.get_secret_value(),
        lifetime=timedelta(minutes=settings.access_token_minutes),
    )
