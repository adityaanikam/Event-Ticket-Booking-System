"""BKG-17: concurrent bookings never oversell.

The app here uses its real session factory, so every request gets its own session and its own
database connection. committed_db is requested so the committed data is truncated afterwards.
"""

import threading
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.clock import FixedClock
from app.config import Settings
from app.main import create_app
from app.repositories.models import Booking, Event
from app.services.events import NewEvent, create_event

PASSWORD = "correct-horse-battery"


@pytest.fixture
def app(
    test_settings: Settings, committed_db: sessionmaker[Session], clock: FixedClock
) -> Iterator[FastAPI]:
    app = create_app(settings=test_settings, clock=clock)
    yield app
    app.state.session_factory.kw["bind"].dispose()  # close its connections before truncating


def headers_for(app: FastAPI, email: str) -> dict[str, str]:
    with TestClient(app) as client:
        client.post("/api/auth/register", json={"email": email, "password": PASSWORD})
        response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_BKG_17_parallel_bookings_never_oversell(
    app: FastAPI, committed_db: sessionmaker[Session], clock: FixedClock
):
    with committed_db() as session:
        event = create_event(
            session,
            clock,
            NewEvent(
                event_code="LAST-SEAT",
                name="Last Seat",
                venue="City Arena",
                category="concert",
                starts_at=clock.now() + timedelta(days=10),
                ticket_price=Decimal("19.99"),
                seats_available=1,
            ),
        )
    buyers = [headers_for(app, f"buyer{n}@example.com") for n in range(2)]
    start_together = threading.Barrier(len(buyers))

    def book(headers: dict[str, str]) -> tuple[int, str | None]:
        with TestClient(app) as client:  # one client, session and connection per thread
            start_together.wait()
            response = client.post(
                f"/api/events/{event.id}/book", headers=headers, json={"tickets": 1}
            )
        return response.status_code, response.json().get("error", {}).get("code")

    with ThreadPoolExecutor(max_workers=len(buyers)) as pool:
        outcomes = sorted(pool.map(book, buyers), key=lambda outcome: outcome[0])

    assert outcomes == [(201, None), (409, "INSUFFICIENT_SEATS")]
    with committed_db() as session:
        assert session.get(Event, event.id).seats_available == 0
        assert session.scalar(select(func.count()).select_from(Booking)) == 1
