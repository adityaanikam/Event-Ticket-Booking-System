import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

import jwt

from app.domain.errors import NotAuthenticatedError
from app.repositories.models import User

ALGORITHM = "HS256"


@dataclass(frozen=True)
class AccessTokenClaims:
    user_id: uuid.UUID
    role: str


def create_access_token(user: User, now: datetime, secret: str, lifetime: timedelta) -> str:
    claims = {
        "sub": str(user.id),
        "role": "admin" if user.is_admin else "user",
        "exp": now + lifetime,
    }
    return jwt.encode(claims, secret, algorithm=ALGORITHM)


def decode_access_token(token: str, now: datetime, secret: str) -> AccessTokenClaims:
    """Verifies signature and claims. Expiry is checked against the injected clock, not the OS."""
    try:
        claims = jwt.decode(
            token,
            secret,
            algorithms=[ALGORITHM],
            options={"verify_exp": False, "require": ["sub", "role", "exp"]},
        )
        if now.timestamp() >= claims["exp"]:
            raise NotAuthenticatedError
        return AccessTokenClaims(user_id=uuid.UUID(claims["sub"]), role=claims["role"])
    except (jwt.InvalidTokenError, ValueError, TypeError) as error:
        raise NotAuthenticatedError from error
