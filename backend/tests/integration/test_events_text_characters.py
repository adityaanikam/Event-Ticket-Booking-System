"""PostgreSQL text cannot hold the NUL character, so it must be refused before it gets there."""

from datetime import timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock

TEXT_FIELDS = ["event_code", "name", "venue", "category"]
WITH_NUL = "ab\u0000cd"


def stored_events(db: Session):
    return db.execute(text("SELECT event_code, name, venue, category FROM events")).all()


@pytest.mark.parametrize("field", TEXT_FIELDS)
def test_EVT_16_create_with_a_nul_character_is_rejected_and_nothing_is_stored(
    client_showing_500s, admin_headers, db: Session, clock: FixedClock, field
):
    body = {
        "event_code": "NUL-01",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": (clock.now() + timedelta(days=10)).isoformat(),
        "ticket_price": "25.00",
        "seats_available": 100,
        field: WITH_NUL,
    }

    response = client_showing_500s.post("/api/events", headers=admin_headers, json=body)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_events(db) == []


@pytest.mark.parametrize("field", TEXT_FIELDS)
def test_EVT_16_update_with_a_nul_character_is_rejected_and_the_event_is_unchanged(
    client_showing_500s, admin_headers, create_event, db: Session, field
):
    event = create_event()
    before = stored_events(db)
    editable = (*TEXT_FIELDS, "starts_at", "ticket_price")
    body = {**{name: event[name] for name in editable}, field: WITH_NUL}

    response = client_showing_500s.put(
        f"/api/events/{event['id']}", headers=admin_headers, json=body
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_events(db) == before
