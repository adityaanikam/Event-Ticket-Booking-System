import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session


def delete(client, headers, event_id: str):
    return client.delete(f"/api/events/{event_id}", headers=headers)


def listed_ids(client, headers) -> set[str]:
    response = client.get("/api/events", headers=headers)
    assert response.status_code == 200
    return {event["id"] for event in response.json()}


def test_EVT_65_admin_deletes_event_without_bookings(client, admin_headers, create_event):
    doomed = create_event(event_code="ROCK-01", name="Event ROCK-01")
    kept = create_event(event_code="JAZZ-01", name="Event JAZZ-01")

    response = delete(client, admin_headers, doomed["id"])

    assert response.status_code == 204
    assert response.content == b""
    assert listed_ids(client, admin_headers) == {kept["id"]}


def test_EVT_66_delete_unknown_event_returns_404(client, admin_headers, create_event):
    kept = create_event(event_code="ROCK-01", name="Event ROCK-01")

    response = delete(client, admin_headers, str(uuid.uuid4()))

    assert response.status_code == 404
    assert response.json().get("error", {}).get("code") == "NOT_FOUND"
    assert listed_ids(client, admin_headers) == {kept["id"]}


def test_AUTH_16_non_admin_cannot_delete_and_state_is_unchanged(
    client, admin_headers, user_headers, create_event
):
    event = create_event(event_code="ROCK-01", name="Event ROCK-01")

    response = delete(client, user_headers, event["id"])

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "FORBIDDEN"
    assert listed_ids(client, admin_headers) == {event["id"]}


def test_AUTH_12_delete_without_token_is_rejected(client, admin_headers, create_event):
    event = create_event(event_code="ROCK-01", name="Event ROCK-01")

    response = delete(client, {}, event["id"])

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
    assert listed_ids(client, admin_headers) == {event["id"]}


def test_EVT_68_code_reuse_after_delete(client, admin_headers, create_event):
    deleted = create_event(event_code="ROCK-01", name="Event ROCK-01")
    assert delete(client, admin_headers, deleted["id"]).status_code == 204

    reused = create_event(event_code="ROCK-01", name="Event ROCK-01")

    assert reused["id"] != deleted["id"]
    assert listed_ids(client, admin_headers) == {reused["id"]}


def stored_counts(db: Session, event_id: str) -> tuple[int, int]:
    """(events with this id, bookings for it), read straight from the tables."""
    events = db.execute(text("SELECT count(*) FROM events WHERE id = :id"), {"id": event_id})
    bookings = db.execute(
        text("SELECT count(*) FROM bookings WHERE event_id = :id"), {"id": event_id}
    )
    return events.scalar_one(), bookings.scalar_one()


@pytest.mark.parametrize("cancel_first", [False, True], ids=["confirmed", "cancelled"])
def test_EVT_67_delete_event_with_bookings_is_rejected(
    client, admin_headers, user_headers, create_event, db: Session, cancel_first
):
    event = create_event(event_code="ROCK-01", name="Event ROCK-01")
    body = {"tickets": 2}
    booked = client.post(f"/api/events/{event['id']}/book", headers=user_headers, json=body)
    assert booked.status_code == 201
    if cancel_first:
        cancelled = client.post(f"/api/bookings/{booked.json()['id']}/cancel", headers=user_headers)
        assert cancelled.status_code == 200

    response = delete(client, admin_headers, event["id"])

    assert (response.status_code, response.json().get("error", {}).get("code")) == (
        409,
        "EVENT_HAS_BOOKINGS",
    )
    assert stored_counts(db, event["id"]) == (1, 1)
