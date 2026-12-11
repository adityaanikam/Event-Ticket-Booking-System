from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.domain.errors import EventCodeTakenError
from app.repositories.models import UNIQUE_EVENT_CODE, Event


class EventRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, event: Event) -> Event:
        """Insert an event. The unique event_code constraint decides duplicates, even in races."""
        try:
            with self._session.begin_nested():
                self._session.add(event)
        except IntegrityError as error:
            if _violated_constraint(error) == UNIQUE_EVENT_CODE:
                raise EventCodeTakenError from error
            raise
        return event


def _violated_constraint(error: IntegrityError) -> str | None:
    diagnostics = getattr(error.orig, "diag", None)
    return getattr(diagnostics, "constraint_name", None)
