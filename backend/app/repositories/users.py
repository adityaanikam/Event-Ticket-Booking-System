import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.domain.errors import EmailTakenError
from app.repositories.models import UNIQUE_EMAIL_INDEX, User


class UserRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, email: str, password_hash: str, is_admin: bool = False) -> User:
        """Insert a user. The unique index on lower(email) decides duplicates, even under races."""
        user = User(email=email, password_hash=password_hash, is_admin=is_admin)
        try:
            with self._session.begin_nested():
                self._session.add(user)
        except IntegrityError as error:
            if _violated_constraint(error) == UNIQUE_EMAIL_INDEX:
                raise EmailTakenError from error
            raise
        return user

    def get(self, user_id: uuid.UUID) -> User | None:
        return self._session.get(User, user_id)

    def find_by_email(self, email: str) -> User | None:
        query = select(User).where(func.lower(User.email) == email.lower())
        return self._session.scalars(query).one_or_none()


def _violated_constraint(error: IntegrityError) -> str | None:
    diagnostics = getattr(error.orig, "diag", None)
    return getattr(diagnostics, "constraint_name", None)
