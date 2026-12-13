import uuid
from datetime import timedelta
from functools import partial

import pytest
from sqlalchemy import text

from tests.integration.stored_state import stored_seats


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


MAX_SEATS_PER_REQUEST = 10_000  # D-27


def test_EVT_74_adding_the_maximum_per_request_is_accepted(
    client_showing_500s, admin_headers, db, event
):
    response = add_seats(
        client_showing_500s, admin_headers, event["id"], {"seats": MAX_SEATS_PER_REQUEST}
    )

    assert response.status_code == 200
    assert stored_seats(db, event["id"]) == event["seats_available"] + MAX_SEATS_PER_REQUEST


@pytest.mark.parametrize(
    "seats",
    [
        pytest.param(MAX_SEATS_PER_REQUEST + 1, id="one_above_limit"),
        pytest.param(3_000_000_000, id="above_database_integer"),
    ],
)
def test_EVT_74_add_seats_above_limit_is_rejected(
    client_showing_500s, admin_headers, db, event, seats
):
    response = add_seats(client_showing_500s, admin_headers, event["id"], {"seats": seats})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_seats(db, event["id"]) == event["seats_available"]


MAX_INTEGER = 2_147_483_647  # PostgreSQL INTEGER, the type of seats_available


def test_EVT_77_add_seats_past_the_database_maximum_is_rejected(
    client_showing_500s, admin_headers, db, event
):
    # The API cannot create an event this full, so set the count directly.
    db.execute(
        text("UPDATE events SET seats_available = :seats WHERE id = :id"),
        {"seats": MAX_INTEGER, "id": event["id"]},
    )
    db.commit()

    response = add_seats(client_showing_500s, admin_headers, event["id"], {"seats": 1})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_seats(db, event["id"]) == MAX_INTEGER


def test_EVT_75_add_seats_reopens_sold_out_event(
    client, admin_headers, user_headers, create_event, db
):
    sold_out = create_event(seats_available=0)  # 0 seats is allowed (D-20)
    book = partial(
        client.post, f"/api/events/{sold_out['id']}/book", headers=user_headers, json={"tickets": 1}
    )
    assert book().json()["error"]["code"] == "INSUFFICIENT_SEATS"

    added = add_seats(client, admin_headers, sold_out["id"], {"seats": 2})
    booked = book()

    assert (added.status_code, booked.status_code) == (200, 201)
    assert stored_seats(db, sold_out["id"]) == 1
