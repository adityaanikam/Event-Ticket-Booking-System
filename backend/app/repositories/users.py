from sqlalchemy.orm import Session

from app.repositories.models import User


class UserRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, email: str, password_hash: str) -> User:
        user = User(email=email, password_hash=password_hash, is_admin=False)
        self._session.add(user)
        self._session.flush()
        return user
