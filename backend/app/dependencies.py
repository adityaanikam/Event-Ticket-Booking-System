from collections.abc import Iterator

from fastapi import Request
from sqlalchemy.orm import Session

from app.clock import Clock
from app.config import Settings


def get_session(request: Request) -> Iterator[Session]:
    """One session per request. Services decide when to commit."""
    with request.app.state.session_factory() as session:
        yield session


def get_clock(request: Request) -> Clock:
    return request.app.state.clock


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings
