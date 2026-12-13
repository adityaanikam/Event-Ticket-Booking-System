from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, bookings, events, health
from app.api.errors import install_error_handlers
from app.clock import Clock, SystemClock
from app.config import Settings, get_settings
from app.db import make_engine, make_session_factory

MIN_JWT_SECRET_BYTES = 32  # D-64: the key length HS256 expects


def create_app(settings: Settings | None = None, clock: Clock | None = None) -> FastAPI:
    settings = settings or get_settings()
    secret = settings.jwt_secret.get_secret_value() if settings.jwt_secret else ""
    if len(secret.encode("utf-8")) < MIN_JWT_SECRET_BYTES:
        raise RuntimeError(
            f"JWT_SECRET must be set to at least {MIN_JWT_SECRET_BYTES} bytes "
            "(see backend/.env.example)."
        )

    app = FastAPI(title="Event Ticket Booking API")
    app.state.settings = settings
    app.state.clock = clock or SystemClock()
    app.state.session_factory = make_session_factory(make_engine(settings.database_url))
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin],
        allow_credentials=False,  # bearer token in a header, no cookies
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.include_router(health.router, prefix="/api")
    app.include_router(auth.router, prefix="/api")
    app.include_router(events.router, prefix="/api")
    app.include_router(bookings.router, prefix="/api")
    install_error_handlers(app)
    return app
