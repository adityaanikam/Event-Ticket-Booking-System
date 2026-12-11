import uuid
from datetime import datetime, timedelta
from decimal import Decimal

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
                "ticket_price": "19.99",
                "seats_available": 100,
            },
        )
        assert response.status_code == 201
        return response.json()

    return create


@pytest.fixture
def event(create_event) -> dict:
    return create_event(starts_in=timedelta(days=10))


def book(client, headers, event_id: str, tickets: object):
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


def stored_seats(db: Session, event_id: str) -> int:
    """Read straight from the table: a started event no longer appears in GET /api/events."""
    query = text("SELECT seats_available FROM events WHERE id = :id")
    return db.execute(query, {"id": event_id}).scalar_one()


def assert_rejected_and_nothing_changed(response, status, code, db: Session, event_id: str):
    assert (response.status_code, response.json().get("error", {}).get("code")) == (status, code)
    assert stored_seats(db, event_id) == 100
    assert stored_bookings(db) == []


@pytest.mark.parametrize("tickets", [0, -1], ids=["zero", "negative"])
def test_BKG_06_zero_or_negative_tickets_are_rejected_and_seats_are_unchanged(
    client, user_headers, event, db: Session, tickets
):
    response = book(client, user_headers, event["id"], tickets)

    assert_rejected_and_nothing_changed(response, 422, "VALIDATION_ERROR", db, event["id"])


@pytest.mark.parametrize("tickets", [1.5, "2", True], ids=["fraction", "string", "boolean"])
def test_BKG_07_non_integer_tickets_are_rejected_and_seats_are_unchanged(
    client, user_headers, event, db: Session, tickets
):
    response = book(client, user_headers, event["id"], tickets)

    assert_rejected_and_nothing_changed(response, 422, "VALIDATION_ERROR", db, event["id"])


def test_BKG_08_more_tickets_than_available_is_rejected_and_seats_are_unchanged(
    client, user_headers, event, db: Session
):
    response = book(client, user_headers, event["id"], tickets=101)

    assert_rejected_and_nothing_changed(response, 409, "INSUFFICIENT_SEATS", db, event["id"])


def test_BKG_11_booking_started_event_is_rejected_and_seats_are_unchanged(
    client, user_headers, create_event, db: Session, clock: FixedClock
):
    event = create_event(starts_in=timedelta(minutes=30))
    clock.advance(timedelta(minutes=31))  # within the 60-minute token lifetime

    response = book(client, user_headers, event["id"], tickets=2)

    assert_rejected_and_nothing_changed(response, 409, "EVENT_ALREADY_STARTED", db, event["id"])


def test_BKG_12_event_starting_now_cannot_be_booked(
    client, user_headers, create_event, db: Session, clock: FixedClock
):
    event = create_event(starts_in=timedelta(minutes=30))
    clock.advance(timedelta(minutes=30))

    response = book(client, user_headers, event["id"], tickets=2)

    assert_rejected_and_nothing_changed(response, 409, "EVENT_ALREADY_STARTED", db, event["id"])


def test_BKG_14_booking_unknown_event_returns_404(client, user_headers, event, db: Session):
    response = book(client, user_headers, str(uuid.uuid4()), tickets=2)

    assert_rejected_and_nothing_changed(response, 404, "NOT_FOUND", db, event["id"])


def test_EVT_57_price_change_does_not_alter_existing_bookings(
    client, admin_headers, user_headers, event, db: Session
):
    assert book(client, user_headers, event["id"], tickets=2).status_code == 201
    editable = ("event_code", "name", "venue", "category", "starts_at")
    changes = {**{field: event[field] for field in editable}, "ticket_price": "99.00"}

    response = client.put(f"/api/events/{event['id']}", headers=admin_headers, json=changes)

    assert response.status_code == 200
    assert response.json()["ticket_price"] == "99.00"
    [booking] = stored_bookings(db)
    assert (booking.unit_price, booking.total_price) == (Decimal("19.99"), Decimal("39.98"))
