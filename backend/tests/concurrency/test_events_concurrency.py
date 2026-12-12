"""EVT-76: concurrent add-seats and bookings never lose an update (D-36).

Like the booking concurrency tests, the app uses its real session factory, so every request
gets its own session and connection; committed_db truncates the committed data afterwards.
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
from app.services.admin_seed import seed_admin
from app.services.events import NewEvent, create_event

PASSWORD = "correct-horse-battery"
INITIAL_SEATS = 5
SEATS_PER_ADDITION = 3
ADDITIONS = 5
BOOKINGS = 10


@pytest.fixture
def app(
    test_settings: Settings, committed_db: sessionmaker[Session], clock: FixedClock
) -> Iterator[FastAPI]:
    app = create_app(settings=test_settings, clock=clock)
    yield app
    app.state.session_factory.kw["bind"].dispose()  # close its connections before truncating


def bearer(app: FastAPI, email: str) -> dict[str, str]:
    with TestClient(app) as client:
        response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_EVT_76_add_seats_and_bookings_in_parallel_lose_no_update(
    app: FastAPI,
    committed_db: sessionmaker[Session],
    clock: FixedClock,
    test_settings: Settings,
):
    with committed_db() as session:
        seed_admin(session, "admin@example.com", PASSWORD, test_settings.bcrypt_rounds)
        event = create_event(
            session,
            clock,
            NewEvent(
                event_code="BUSY",
                name="Busy Night",
                venue="City Arena",
                category="concert",
                starts_at=clock.now() + timedelta(days=10),
                ticket_price=Decimal("19.99"),
                seats_available=INITIAL_SEATS,
            ),
        )
    with TestClient(app) as client:
        client.post("/api/auth/register", json={"email": "fan@example.com", "password": PASSWORD})
    admin, fan = bearer(app, "admin@example.com"), bearer(app, "fan@example.com")
    requests = [("add", admin)] * ADDITIONS + [("book", fan)] * BOOKINGS
    start_together = threading.Barrier(len(requests))

    def send(request: tuple[str, dict[str, str]]) -> tuple[str, int]:
        kind, headers = request
        path, body = {
            "add": ("add-seats", {"seats": SEATS_PER_ADDITION}),
            "book": ("book", {"tickets": 1}),
        }[kind]
        with TestClient(app) as client:  # one client, session and connection per thread
            start_together.wait()
            response = client.post(f"/api/events/{event.id}/{path}", headers=headers, json=body)
        return kind, response.status_code

    with ThreadPoolExecutor(max_workers=len(requests)) as pool:
        outcomes = list(pool.map(send, requests))

    added = sum(1 for kind, status in outcomes if kind == "add" and status == 200)
    booked = sum(1 for kind, status in outcomes if kind == "book" and status == 201)
    assert all(status in (200, 201, 409) for _, status in outcomes), outcomes
    with committed_db() as session:
        final_seats = session.get(Event, event.id).seats_available
        stored_bookings = session.scalar(select(func.count()).select_from(Booking))
    assert final_seats == INITIAL_SEATS + added * SEATS_PER_ADDITION - booked
    assert stored_bookings == booked


PARALLEL_CREATES = 10


def test_EVT_05_concurrent_creates_with_same_code_create_only_one_event(
    app: FastAPI,
    committed_db: sessionmaker[Session],
    clock: FixedClock,
    test_settings: Settings,
):
    with committed_db() as session:
        seed_admin(session, "admin@example.com", PASSWORD, test_settings.bcrypt_rounds)
    admin = bearer(app, "admin@example.com")
    body = {
        "event_code": "SAME-CODE",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": (clock.now() + timedelta(days=10)).isoformat(),
        "ticket_price": "25.00",
        "seats_available": 100,
    }
    start_together = threading.Barrier(PARALLEL_CREATES)

    def create(_: int) -> tuple[int, str | None]:
        # A server error comes back as a 500 response instead of crashing the worker thread.
        with TestClient(app, raise_server_exceptions=False) as client:
            start_together.wait()
            response = client.post("/api/events", headers=admin, json=body)
        return response.status_code, response.json().get("error", {}).get("code")

    with ThreadPoolExecutor(max_workers=PARALLEL_CREATES) as pool:
        outcomes = sorted(pool.map(create, range(PARALLEL_CREATES)), key=lambda o: o[0])

    assert outcomes == [(201, None)] + [(409, "EVENT_CODE_TAKEN")] * (PARALLEL_CREATES - 1)
    with committed_db() as session:
        assert session.scalar(select(func.count()).select_from(Event)) == 1
