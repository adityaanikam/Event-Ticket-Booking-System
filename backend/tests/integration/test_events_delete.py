import uuid
from datetime import timedelta

import pytest

from app.clock import FixedClock


@pytest.fixture
def create_event(client, admin_headers, clock: FixedClock):
    def create(code: str) -> dict:
        response = client.post(
            "/api/events",
            headers=admin_headers,
            json={
                "event_code": code,
                "name": f"Event {code}",
                "venue": "City Arena",
                "category": "concert",
                "starts_at": (clock.now() + timedelta(days=10)).isoformat(),
                "ticket_price": "25.00",
                "seats_available": 100,
            },
        )
        assert response.status_code == 201
        return response.json()

    return create


def delete(client, headers, event_id: str):
    return client.delete(f"/api/events/{event_id}", headers=headers)


def listed_ids(client, headers) -> set[str]:
    response = client.get("/api/events", headers=headers)
    assert response.status_code == 200
    return {event["id"] for event in response.json()}


def test_EVT_65_admin_deletes_event_without_bookings(client, admin_headers, create_event):
    doomed = create_event("ROCK-01")
    kept = create_event("JAZZ-01")

    response = delete(client, admin_headers, doomed["id"])

    assert response.status_code == 204
    assert response.content == b""
    assert listed_ids(client, admin_headers) == {kept["id"]}


def test_EVT_66_delete_unknown_event_returns_404(client, admin_headers, create_event):
    kept = create_event("ROCK-01")

    response = delete(client, admin_headers, str(uuid.uuid4()))

    assert response.status_code == 404
    assert response.json().get("error", {}).get("code") == "NOT_FOUND"
    assert listed_ids(client, admin_headers) == {kept["id"]}


def test_AUTH_16_non_admin_cannot_delete_and_state_is_unchanged(
    client, admin_headers, user_headers, create_event
):
    event = create_event("ROCK-01")

    response = delete(client, user_headers, event["id"])

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"
    assert listed_ids(client, admin_headers) == {event["id"]}


def test_AUTH_12_delete_without_token_is_rejected(client, admin_headers, create_event):
    event = create_event("ROCK-01")

    response = delete(client, {}, event["id"])

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
    assert listed_ids(client, admin_headers) == {event["id"]}


def test_EVT_68_code_reuse_after_delete(client, admin_headers, create_event):
    deleted = create_event("ROCK-01")
    assert delete(client, admin_headers, deleted["id"]).status_code == 204

    reused = create_event("ROCK-01")

    assert reused["id"] != deleted["id"]
    assert listed_ids(client, admin_headers) == {reused["id"]}
