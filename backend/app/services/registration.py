from sqlalchemy.orm import Session

from app.repositories.models import User
from app.repositories.users import UserRepository
from app.services.passwords import hash_password


def register_user(session: Session, email: str, password: str) -> User:
    user = UserRepository(session).add(email=email, password_hash=hash_password(password))
    session.commit()
    return user
