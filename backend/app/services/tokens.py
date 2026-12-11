from datetime import datetime, timedelta

import jwt

from app.repositories.models import User

ALGORITHM = "HS256"


def create_access_token(user: User, now: datetime, secret: str, lifetime: timedelta) -> str:
    claims = {
        "sub": str(user.id),
        "role": "admin" if user.is_admin else "user",
        "exp": now + lifetime,
    }
    return jwt.encode(claims, secret, algorithm=ALGORITHM)
