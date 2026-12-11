from collections.abc import Iterator

from fastapi import Request
from sqlalchemy.orm import Session

from app.clock import Clock


def get_session(request: Request) -> Iterator[Session]:
    """One session per request. Services decide when to commit."""
    with request.app.state.session_factory() as session:
        yield session


def get_clock(request: Request) -> Clock:
    return request.app.state.clock
