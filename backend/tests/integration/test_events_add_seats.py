import uuid
from datetime import timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock


@pytest.fixture
def create_event(client, admin_headers, clock: FixedClock):
    def create(starts_in: timedelta) -> dict:
        response = client.post(
            "/api/events",
            headers=admin_headers,
            json={
                "event_code": "ROCK-01",
                "name": "Rock Night",
                "venue": "City Arena",
                "category": "concert",
                "starts_at": (clock.now() + starts_in).isoformat(),
                "ticket_price": "25.00",
                "seats_available": 100,
            },
        )
        assert response.status_code == 201
        return response.json()

    return create


@pytest.fixture
def event(create_event) -> dict:
    return create_event(starts_in=timedelta(days=10))


def add_seats(client, headers, event_id: str, body: dict):
    return client.post(f"/api/events/{event_id}/add-seats", headers=headers, json=body)


def stored(client, headers, event_id: str) -> dict:
    response = client.get("/api/events", headers=headers)
    assert response.status_code == 200
    return {listed["id"]: listed for listed in response.json()}[event_id]


def test_EVT_70_add_seats_increases_seats_available(client, admin_headers, event):
    response = add_seats(client, admin_headers, event["id"], {"seats": 50})

    assert response.status_code == 200
    assert response.json() == {**event, "seats_available": 150}
    assert stored(client, admin_headers, event["id"]) == {**event, "seats_available": 150}


@pytest.mark.parametrize("seats", [0, -1, 1.5, True, False])
def test_EVT_71_invalid_seat_count_is_rejected_and_seats_are_unchanged(
    client, admin_headers, event, seats
):
    response = add_seats(client, admin_headers, event["id"], {"seats": seats})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored(client, admin_headers, event["id"]) == event


def test_AUTH_16_add_seats_is_admin_only(client, admin_headers, user_headers, event):
    response = add_seats(client, user_headers, event["id"], {"seats": 50})

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"
    assert stored(client, admin_headers, event["id"]) == event


def stored_seats(db: Session, event_id: str) -> int:
    """Read straight from the table: a started event no longer appears in GET /api/events."""
    query = text("SELECT seats_available FROM events WHERE id = :id")
    return db.execute(query, {"id": event_id}).scalar_one()


@pytest.mark.parametrize(
    "elapsed",
    [
        pytest.param(timedelta(minutes=30), id="starts_exactly_now"),
        pytest.param(timedelta(minutes=31), id="started_a_minute_ago"),
    ],
)
def test_EVT_73_add_seats_to_started_event_is_rejected(
    client, admin_headers, create_event, clock, db, elapsed
):
    # Starts 30 minutes from now, so the clock can pass it within the 60-minute token lifetime.
    event = create_event(starts_in=timedelta(minutes=30))
    clock.advance(elapsed)

    response = add_seats(client, admin_headers, event["id"], {"seats": 50})

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "EVENT_ALREADY_STARTED"
    assert stored_seats(db, event["id"]) == 100


def test_EVT_72_add_seats_to_unknown_event_returns_404(client, admin_headers, event):
    response = add_seats(client, admin_headers, str(uuid.uuid4()), {"seats": 50})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
    assert stored(client, admin_headers, event["id"]) == event
