"""Login and event fixtures shared by integration tests that call protected endpoints."""

from collections.abc import Iterator
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.clock import FixedClock
from app.config import Settings
from app.services.admin_seed import seed_admin

PASSWORD = "correct-horse-battery"


def bearer(client, email: str) -> dict[str, str]:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin_headers(client, db: Session, test_settings: Settings) -> dict[str, str]:
    seed_admin(
        db,
        email="admin@example.com",
        password=PASSWORD,
        bcrypt_rounds=test_settings.bcrypt_rounds,
    )
    return bearer(client, "admin@example.com")


@pytest.fixture
def user_headers(client) -> dict[str, str]:
    client.post("/api/auth/register", json={"email": "user@example.com", "password": PASSWORD})
    return bearer(client, "user@example.com")


@pytest.fixture
def create_event(client, admin_headers, clock: FixedClock):
    """Creates an event through the API, `starts_in` after the clock's now.

    Every field can be overridden, e.g. `create_event(event_code="JAZZ-01", seats_available=5)`.
    """

    def create(starts_in: timedelta = timedelta(days=10), **overrides) -> dict:
        body = {
            "event_code": "ROCK-01",
            "name": "Rock Night",
            "venue": "City Arena",
            "category": "concert",
            "starts_at": (clock.now() + starts_in).isoformat(),
            "ticket_price": "25.00",
            "seats_available": 100,
            **overrides,
        }
        response = client.post("/api/events", headers=admin_headers, json=body)
        assert response.status_code == 201
        return response.json()

    return create


@pytest.fixture
def book_tickets(client):
    """Books through the API, checks it succeeded and returns the booking.

    For setup only: tests of rejected bookings post to /book themselves.
    """

    def book(event_id: str, headers: dict[str, str], tickets: int = 1) -> dict:
        body = {"tickets": tickets}
        response = client.post(f"/api/events/{event_id}/book", headers=headers, json=body)
        assert response.status_code == 201
        return response.json()

    return book


@pytest.fixture
def client_showing_500s(client) -> Iterator[TestClient]:
    """Same app and session as `client`, but a server error comes back as a 500 response
    instead of being re-raised, so a test can assert "422, never 500"."""
    with TestClient(client.app, raise_server_exceptions=False) as tolerant_client:
        yield tolerant_client
