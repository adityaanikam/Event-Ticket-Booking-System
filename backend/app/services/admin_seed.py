from sqlalchemy.orm import Session

from app.config import DEFAULT_BCRYPT_ROUNDS
from app.repositories.users import UserRepository
from app.services.passwords import hash_password


def seed_admin(
    session: Session, email: str, password: str, bcrypt_rounds: int = DEFAULT_BCRYPT_ROUNDS
) -> None:
    """Ensures an admin with this email exists (D-03).

    Idempotent: an existing user (any letter case) is promoted and keeps their password.
    """
    users = UserRepository(session)
    user = users.find_by_email(email)
    if user is None:
        password_hash = hash_password(password, rounds=bcrypt_rounds)
        users.add(email=email, password_hash=password_hash, is_admin=True)
    else:
        user.is_admin = True
    session.commit()
