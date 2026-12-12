import uuid
from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock


@pytest.fixture
def event(create_event) -> dict:
    return create_event()


@pytest.fixture
def booking(client, user_headers, event) -> dict:
    response = client.post(
        f"/api/events/{event['id']}/book", headers=user_headers, json={"tickets": 2}
    )
    assert response.status_code == 201
    return response.json()


def cancel(client, headers, booking_id: str):
    return client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)


def stored_booking(db: Session, booking_id: str):
    query = text("SELECT status, cancelled_at FROM bookings WHERE id = :id")
    return db.execute(query, {"id": booking_id}).one()


def stored_seats(db: Session, event_id: str) -> int:
    query = text("SELECT seats_available FROM events WHERE id = :id")
    return db.execute(query, {"id": event_id}).scalar_one()


def test_CAN_01_owner_cancels_confirmed_booking_before_start(client, user_headers, booking):
    response = cancel(client, user_headers, booking["id"])

    assert response.status_code == 200
    assert response.json()["id"] == booking["id"]
    assert response.json()["status"] == "cancelled"


def test_CAN_02_cancel_marks_booking_cancelled_with_timestamp(
    client, user_headers, booking, db: Session, clock: FixedClock
):
    clock.advance(timedelta(minutes=5))  # a moment that is not the booking time

    response = cancel(client, user_headers, booking["id"])

    assert response.status_code == 200
    assert datetime.fromisoformat(response.json()["cancelled_at"]) == clock.now()
    assert tuple(stored_booking(db, booking["id"])) == ("cancelled", clock.now())


def test_CAN_03_cancel_returns_tickets_to_seats_available(
    client, user_headers, event, booking, db: Session
):
    assert stored_seats(db, event["id"]) == 98

    response = cancel(client, user_headers, booking["id"])

    assert response.status_code == 200
    assert stored_seats(db, event["id"]) == 100


def other_user_headers(client) -> dict[str, str]:
    credentials = {"email": "other@example.com", "password": "another-long-password"}
    assert client.post("/api/auth/register", json=credentials).status_code == 201
    response = client.post("/api/auth/login", json=credentials)
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def assert_rejected_and_nothing_changed(response, status, code, db, booking, event):
    assert (response.status_code, response.json().get("error", {}).get("code")) == (status, code)
    assert tuple(stored_booking(db, booking["id"])) == ("confirmed", None)
    assert stored_seats(db, event["id"]) == 98


def test_CAN_05_other_user_cannot_cancel_and_nothing_changes(
    client, event, booking, db: Session
):
    response = cancel(client, other_user_headers(client), booking["id"])

    assert_rejected_and_nothing_changed(response, 403, "FORBIDDEN", db, booking, event)


def test_CAN_10_cancel_unknown_booking_returns_404(
    client, user_headers, event, booking, db: Session
):
    response = cancel(client, user_headers, str(uuid.uuid4()))

    assert_rejected_and_nothing_changed(response, 404, "NOT_FOUND", db, booking, event)


def test_CAN_07_second_cancel_is_rejected_and_seats_are_unchanged(
    client, user_headers, event, booking, db: Session, clock: FixedClock
):
    assert cancel(client, user_headers, booking["id"]).status_code == 200
    first_cancelled_at = clock.now()
    clock.advance(timedelta(minutes=5))

    response = cancel(client, user_headers, booking["id"])

    assert (response.status_code, response.json().get("error", {}).get("code")) == (
        409,
        "BOOKING_ALREADY_CANCELLED",
    )
    assert tuple(stored_booking(db, booking["id"])) == ("cancelled", first_cancelled_at)
    assert stored_seats(db, event["id"]) == 100


@pytest.fixture
def event_soon(create_event) -> dict:
    return create_event(starts_in=timedelta(minutes=30))  # reachable within the token lifetime


@pytest.fixture
def booking_soon(client, user_headers, event_soon) -> dict:
    response = client.post(
        f"/api/events/{event_soon['id']}/book", headers=user_headers, json={"tickets": 2}
    )
    assert response.status_code == 201
    return response.json()


def test_CAN_08_cancel_after_start_is_rejected_and_nothing_changes(
    client, user_headers, event_soon, booking_soon, db: Session, clock: FixedClock
):
    clock.advance(timedelta(minutes=30, seconds=1))

    response = cancel(client, user_headers, booking_soon["id"])

    assert_rejected_and_nothing_changed(
        response, 409, "EVENT_ALREADY_STARTED", db, booking_soon, event_soon
    )


def test_CAN_09_cancel_at_start_time_is_rejected(
    client, user_headers, event_soon, booking_soon, db: Session, clock: FixedClock
):
    clock.advance(timedelta(minutes=30))

    response = cancel(client, user_headers, booking_soon["id"])

    assert_rejected_and_nothing_changed(
        response, 409, "EVENT_ALREADY_STARTED", db, booking_soon, event_soon
    )


def test_CAN_04_cancel_keeps_tickets_and_total_price(client, user_headers, booking, db: Session):
    response = cancel(client, user_headers, booking["id"])

    assert response.status_code == 200
    kept = ("tickets", "unit_price", "total_price")
    assert {field: response.json()[field] for field in kept} == {
        "tickets": 2,
        "unit_price": "25.00",
        "total_price": "50.00",
    }
    query = text("SELECT tickets, unit_price, total_price FROM bookings WHERE id = :id")
    assert tuple(db.execute(query, {"id": booking["id"]}).one()) == (
        2,
        Decimal("25.00"),
        Decimal("50.00"),
    )


def test_CAN_13_cancel_requires_authentication(client, event, booking, db: Session):
    response = cancel(client, {}, booking["id"])

    assert_rejected_and_nothing_changed(response, 401, "UNAUTHORIZED", db, booking, event)
