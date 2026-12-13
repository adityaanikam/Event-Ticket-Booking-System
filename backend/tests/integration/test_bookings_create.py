import uuid
from datetime import datetime, timedelta
from decimal import Decimal
from functools import partial

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.clock import FixedClock
from app.repositories.constraints import violated_constraint
from tests.integration.stored_state import stored_seats


@pytest.fixture
def create_event(create_event):
    """Every event here costs 19.99, so the expected totals (39.98, 99950.00) stay exact."""
    return partial(create_event, ticket_price="19.99")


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


def test_BKG_13_error_precedence_started_vs_insufficient_seats(
    client, user_headers, create_event, db: Session, clock: FixedClock
):
    event = create_event(starts_in=timedelta(minutes=30), seats_available=1)
    clock.advance(timedelta(minutes=31))  # started, within the 60-minute token lifetime

    response = book(client, user_headers, event["id"], tickets=2)  # and 1 seat < 2 tickets

    assert (response.status_code, response.json()["error"]["code"]) == (
        409,
        "EVENT_ALREADY_STARTED",
    )
    assert stored_seats(db, event["id"]) == 1
    assert stored_bookings(db) == []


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


def test_BKG_09_booking_all_remaining_seats_succeeds(client, user_headers, event, db: Session):
    response = book(client, user_headers, event["id"], tickets=100)

    assert response.status_code == 201
    assert stored_seats(db, event["id"]) == 0


def test_BKG_10_sold_out_event_cannot_be_booked(client, user_headers, event, db: Session):
    assert book(client, user_headers, event["id"], tickets=100).status_code == 201

    response = book(client, user_headers, event["id"], tickets=1)

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "INSUFFICIENT_SEATS"
    assert stored_seats(db, event["id"]) == 0
    assert len(stored_bookings(db)) == 1


def test_BKG_15_booking_requires_authentication(client, event, db: Session):
    response = book(client, {}, event["id"], tickets=2)

    assert_rejected_and_nothing_changed(response, 401, "UNAUTHORIZED", db, event["id"])


def test_BKG_19_no_artificial_ticket_cap_beyond_available_seats(
    client, user_headers, create_event, db: Session
):
    event = create_event(starts_in=timedelta(days=10), seats_available=5000)

    response = book(client, user_headers, event["id"], tickets=5000)

    assert response.status_code == 201
    assert response.json()["total_price"] == "99950.00"
    assert stored_seats(db, event["id"]) == 0


def test_BKG_22_total_price_too_large_is_rejected_and_nothing_changes(
    client_showing_500s, user_headers, create_event, db: Session
):
    # Two tickets at the highest price are 199999999.98, above NUMERIC(10,2).
    dear = create_event(ticket_price="99999999.99")

    response = book(client_showing_500s, user_headers, dear["id"], tickets=2)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_seats(db, dear["id"]) == 100
    assert stored_bookings(db) == []


TOO_MANY_FOR_THE_DATABASE = 2_147_483_648  # one above PostgreSQL INTEGER


def test_BKG_23_huge_ticket_count_is_insufficient_seats_and_nothing_changes(
    client_showing_500s, user_headers, event, db: Session
):
    response = book(
        client_showing_500s, user_headers, event["id"], tickets=TOO_MANY_FOR_THE_DATABASE
    )

    assert_rejected_and_nothing_changed(response, 409, "INSUFFICIENT_SEATS", db, event["id"])


def test_BKG_23_huge_ticket_count_for_unknown_event_returns_404(
    client_showing_500s, user_headers, event, db: Session
):
    response = book(
        client_showing_500s, user_headers, str(uuid.uuid4()), tickets=TOO_MANY_FOR_THE_DATABASE
    )

    assert_rejected_and_nothing_changed(response, 404, "NOT_FOUND", db, event["id"])


def test_BKG_20_repeat_booking_by_same_user_succeeds(client, user_headers, event, db: Session):
    first = book(client, user_headers, event["id"], tickets=2)
    second = book(client, user_headers, event["id"], tickets=2)

    assert (first.status_code, second.status_code) == (201, 201)
    assert first.json()["id"] != second.json()["id"]
    assert len(stored_bookings(db)) == 2
    assert stored_seats(db, event["id"]) == 96


def test_BKG_21_admin_can_book_tickets(client, admin_headers, event, db: Session):
    response = book(client, admin_headers, event["id"], tickets=2)

    assert response.status_code == 201
    [booking] = stored_bookings(db)
    assert booking.email == "admin@example.com"
    assert stored_seats(db, event["id"]) == 98


@pytest.mark.parametrize(
    ("statement", "constraint"),
    [
        pytest.param(
            "UPDATE events SET seats_available = -1",
            "ck_events_seats_available_non_negative",
            id="negative_seats",
        ),
        pytest.param(
            "UPDATE bookings SET tickets = 0, total_price = 0",  # total stays consistent
            "ck_bookings_tickets_positive",
            id="zero_tickets",
        ),
    ],
)
def test_BKG_18_database_constraints_reject_negative_seats_and_tickets(
    client, user_headers, event, db: Session, statement, constraint
):
    assert book(client, user_headers, event["id"], tickets=2).status_code == 201

    with pytest.raises(IntegrityError) as failure, db.begin_nested():
        db.execute(text(statement))

    assert violated_constraint(failure.value) == constraint
    assert stored_seats(db, event["id"]) == 98
    assert [booking.tickets for booking in stored_bookings(db)] == [2]
