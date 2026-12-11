from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.clock import Clock
from app.config import Settings
from app.dependencies import get_app_settings, get_clock
from app.domain.errors import NotAuthenticatedError
from app.services.tokens import AccessTokenClaims, decode_access_token

# auto_error=False: a missing token raises our own error, so it gets the standard error shape.
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    clock: Annotated[Clock, Depends(get_clock)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> AccessTokenClaims:
    if credentials is None:
        raise NotAuthenticatedError
    return decode_access_token(
        credentials.credentials,
        now=clock.now(),
        secret=settings.jwt_secret.get_secret_value(),
    )
