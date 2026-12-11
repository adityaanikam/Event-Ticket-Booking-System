from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.clock import Clock
from app.config import Settings
from app.dependencies import get_app_settings, get_clock, get_session
from app.domain.errors import ForbiddenError, NotAuthenticatedError
from app.repositories.models import User
from app.services.authentication import authenticate

# auto_error=False: a missing token raises our own error, so it gets the standard error shape.
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Clock, Depends(get_clock)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> User:
    if credentials is None:
        raise NotAuthenticatedError
    return authenticate(session, clock, settings, credentials.credentials)


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Admin rights come from the stored user, so revoking them applies on the next request."""
    if not user.is_admin:
        raise ForbiddenError
    return user
