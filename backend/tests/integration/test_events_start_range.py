"""A start time can be a valid ISO 8601 value and still fall outside what can be read back."""

from sqlalchemy import text
from sqlalchemy.orm import Session

YEAR_10000_IN_UTC = "9999-12-31T23:00:00-05:00"  # 10000-01-01T04:00:00Z


def stored_events(db: Session):
    return db.execute(text("SELECT event_code, starts_at::text FROM events")).all()


def test_EVT_15_create_with_a_start_past_year_9999_is_rejected_and_nothing_is_stored(
    client_showing_500s, admin_headers, db: Session
):
    body = {
        "event_code": "FAR-01",
        "name": "Far Future",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": YEAR_10000_IN_UTC,
        "ticket_price": "25.00",
        "seats_available": 100,
    }

    response = client_showing_500s.post("/api/events", headers=admin_headers, json=body)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_events(db) == []
    assert client_showing_500s.get("/api/events", headers=admin_headers).status_code == 200


def test_EVT_15_update_to_a_start_past_year_9999_is_rejected_and_the_event_is_unchanged(
    client_showing_500s, admin_headers, create_event, db: Session
):
    event = create_event()
    before = stored_events(db)
    editable = ("event_code", "name", "venue", "category", "ticket_price")
    body = {**{field: event[field] for field in editable}, "starts_at": YEAR_10000_IN_UTC}

    response = client_showing_500s.put(
        f"/api/events/{event['id']}", headers=admin_headers, json=body
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_events(db) == before
    assert client_showing_500s.get("/api/events", headers=admin_headers).status_code == 200
