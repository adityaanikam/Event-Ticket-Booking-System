import uuid
from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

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
            "ticket_price": "19.99",
            "seats_available": 100,
        },
    )
    assert response.status_code == 201
    return response.json()


def book(client, headers, event_id: str, tickets: int):
    return client.post(f"/api/events/{event_id}/book", headers=headers, json={"tickets": tickets})


def seats_available(client, headers, event_id: str) -> int:
    response = client.get("/api/events", headers=headers)
    assert response.status_code == 200
    return {listed["id"]: listed for listed in response.json()}[event_id]["seats_available"]


def stored_bookings(db: Session):
    return db.execute(
        text(
            "SELECT b.id, u.email, b.event_id, b.tickets, b.unit_price, b.total_price,"
            " b.booked_at, b.status, b.cancelled_at"
            " FROM bookings b JOIN users u ON u.id = b.user_id"
        )
    ).all()


def test_BKG_01_booking_with_enough_seats_succeeds(client, user_headers, event):
    response = book(client, user_headers, event["id"], tickets=2)

    assert response.status_code == 201
    body = response.json()
    assert uuid.UUID(body["id"])
    assert {key: body[key] for key in ("tickets", "unit_price", "total_price", "status")} == {
        "tickets": 2,
        "unit_price": "19.99",
        "total_price": "39.98",
        "status": "confirmed",
    }


def test_BKG_02_successful_booking_decreases_seats_by_ticket_count(client, user_headers, event):
    response = book(client, user_headers, event["id"], tickets=2)

    assert response.status_code == 201
    assert seats_available(client, user_headers, event["id"]) == 98


def test_BKG_03_booking_record_is_stored_with_all_fields(
    client, user_headers, event, db: Session, clock: FixedClock
):
    response = book(client, user_headers, event["id"], tickets=2)

    assert response.status_code == 201
    assert stored_bookings(db) == [
        (
            uuid.UUID(response.json()["id"]),
            "user@example.com",
            uuid.UUID(event["id"]),
            2,
            Decimal("19.99"),
            Decimal("39.98"),
            clock.now(),
            "confirmed",
            None,
        )
    ]


def test_BKG_05_booked_at_is_clock_now(client, user_headers, event, clock: FixedClock):
    clock.advance(timedelta(minutes=5))  # a moment that is not the event's creation time

    response = book(client, user_headers, event["id"], tickets=2)

    assert response.status_code == 201
    assert datetime.fromisoformat(response.json()["booked_at"]) == clock.now()
