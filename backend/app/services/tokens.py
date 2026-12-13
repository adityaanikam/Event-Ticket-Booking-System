import uuid
from datetime import datetime, timedelta

import jwt

from app.domain.errors import NotAuthenticatedError
from app.repositories.models import User

ALGORITHM = "HS256"


def create_access_token(user: User, now: datetime, secret: str, lifetime: timedelta) -> str:
    claims = {
        "sub": str(user.id),
        "role": "admin" if user.is_admin else "user",
        "exp": now + lifetime,
    }
    return jwt.encode(claims, secret, algorithm=ALGORITHM)


def decode_access_token(token: str, now: datetime, secret: str) -> uuid.UUID:
    """Verifies signature and claims, and returns the token's user id.

    Expiry is checked against the injected clock, not the OS.
    """
    try:
        claims = jwt.decode(
            token,
            secret,
            algorithms=[ALGORITHM],
            options={"verify_exp": False, "require": ["sub", "role", "exp"]},
        )
        if now.timestamp() >= claims["exp"]:
            raise NotAuthenticatedError
        return uuid.UUID(claims["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError) as error:
        raise NotAuthenticatedError from error
