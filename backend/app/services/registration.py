from sqlalchemy.orm import Session

from app.repositories.models import User
from app.repositories.users import UserRepository
from app.services.passwords import hash_password


def register_user(session: Session, email: str, password: str, bcrypt_rounds: int) -> User:
    password_hash = hash_password(password, rounds=bcrypt_rounds)
    user = UserRepository(session).add(email=email, password_hash=password_hash)
    session.commit()
    return user
