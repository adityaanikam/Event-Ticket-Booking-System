from datetime import timedelta

import pytest

from app.clock import FixedClock


@pytest.fixture
def event(client, admin_headers, clock: FixedClock) -> dict:
    response = client.post(
        "/api/events",
        headers=admin_headers,
        json={
            "event_code": "ROCK-01",
            "name": "Rock Night",
            "venue": "City Arena",
            "category": "concert",
            "starts_at": (clock.now() + timedelta(days=10)).isoformat(),
            "ticket_price": "25.00",
            "seats_available": 100,
        },
    )
    assert response.status_code == 201
    return response.json()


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
