from sqlalchemy.orm import Session

from app.repositories.models import Event


class EventRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def add(self, event: Event) -> Event:
        self._session.add(event)
        self._session.flush()
        return event
