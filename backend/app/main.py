from fastapi import FastAPI

from app.api import auth, health
from app.clock import Clock, SystemClock
from app.config import Settings, get_settings
from app.db import make_engine, make_session_factory


def create_app(settings: Settings | None = None, clock: Clock | None = None) -> FastAPI:
    settings = settings or get_settings()

    app = FastAPI(title="Event Ticket Booking API")
    app.state.settings = settings
    app.state.clock = clock or SystemClock()
    app.state.session_factory = make_session_factory(make_engine(settings.database_url))
    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    return app
