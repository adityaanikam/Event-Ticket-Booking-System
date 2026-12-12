import uuid
from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock
from tests.integration.event_text_limits import FIELDS, MAX_LENGTHS, text_of_length
from tests.integration.json_numbers import PRICES_AS_JSON_NUMBERS, body_with_raw_number


@pytest.fixture
def original(clock: FixedClock) -> dict:
    return {
        "event_code": "ROCK-01",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": (clock.now() + timedelta(days=10)).isoformat(),
        "ticket_price": "25.00",
        "seats_available": 100,
    }


@pytest.fixture
def create_event(client, admin_headers):
    def create(body: dict) -> dict:
        response = client.post("/api/events", headers=admin_headers, json=body)
        assert response.status_code == 201
        return response.json()

    return create


def replacement(clock: FixedClock, event_code: str = "ROCK-01") -> dict:
    """Every editable field (D-22: full replacement); seats_available is not editable (D-23)."""
    return {
        "event_code": event_code,
        "name": "Rock Night Reloaded",
        "venue": "Riverside Park",
        "category": "festival",
        "starts_at": (clock.now() + timedelta(days=20)).isoformat(),
        "ticket_price": "30.50",
    }


def update(client, headers, event_id: str, body: dict):
    return client.put(f"/api/events/{event_id}", headers=headers, json=body)


def listed(client, headers) -> dict[str, dict]:
    response = client.get("/api/events", headers=headers)
    assert response.status_code == 200
    return {event["id"]: event for event in response.json()}


def error_code(response) -> str | None:
    return response.json().get("error", {}).get("code")


def test_EVT_50_admin_updates_event(client, admin_headers, create_event, original, clock):
    event = create_event(original)

    response = update(client, admin_headers, event["id"], replacement(clock))

    assert response.status_code == 200
    body = response.json()
    assert datetime.fromisoformat(body["starts_at"]) == clock.now() + timedelta(days=20)
    expected = {
        "id": event["id"],
        "event_code": "ROCK-01",
        "name": "Rock Night Reloaded",
        "venue": "Riverside Park",
        "category": "festival",
        "starts_at": body["starts_at"],
        "ticket_price": "30.50",
        "seats_available": 100,
    }
    assert body == expected
    assert listed(client, admin_headers)[event["id"]] == expected


def test_EVT_51_update_to_existing_code_is_rejected_and_event_is_unchanged(
    client, admin_headers, create_event, original, clock
):
    create_event({**original, "event_code": "JAZZ-01"})
    event = create_event(original)

    response = update(client, admin_headers, event["id"], replacement(clock, " jazz-01 "))

    assert response.status_code == 409
    assert error_code(response) == "EVENT_CODE_TAKEN"
    assert listed(client, admin_headers)[event["id"]] == event


def test_EVT_52_update_keeping_own_code_succeeds(
    client, admin_headers, create_event, original, clock
):
    event = create_event(original)

    response = update(client, admin_headers, event["id"], replacement(clock, "rock-01"))

    assert response.status_code == 200
    assert response.json()["event_code"] == "ROCK-01"
    assert response.json()["name"] == "Rock Night Reloaded"


def test_EVT_56_update_unknown_event_returns_404(
    client, admin_headers, create_event, original, clock
):
    event = create_event(original)

    response = update(client, admin_headers, str(uuid.uuid4()), replacement(clock))

    assert response.status_code == 404
    assert error_code(response) == "NOT_FOUND"
    assert listed(client, admin_headers) == {event["id"]: event}


@pytest.mark.parametrize("seats", [100, 500])
def test_EVT_53_put_cannot_change_seats_available(
    client, admin_headers, create_event, original, clock, seats
):
    # 100 equals the stored value: the field itself is disallowed, not just a different number.
    event = create_event(original)

    response = update(
        client, admin_headers, event["id"], {**replacement(clock), "seats_available": seats}
    )

    assert response.status_code == 422
    assert error_code(response) == "VALIDATION_ERROR"
    assert listed(client, admin_headers)[event["id"]] == event


@pytest.mark.parametrize(
    "offset",
    [
        pytest.param(timedelta(0), id="exactly_now"),
        pytest.param(timedelta(seconds=-1), id="one_second_ago"),
    ],
)
def test_EVT_59_cannot_move_event_into_the_past(
    client, admin_headers, create_event, original, clock, offset
):
    event = create_event(original)
    body = {**replacement(clock), "starts_at": (clock.now() + offset).isoformat()}

    response = update(client, admin_headers, event["id"], body)

    assert response.status_code == 422
    assert error_code(response) == "EVENT_IN_PAST"
    assert listed(client, admin_headers)[event["id"]] == event


def stored_row(db: Session, event_id: str):
    """Read straight from the table: a started event no longer appears in GET /api/events."""
    return db.execute(
        text(
            "SELECT event_code, name, venue, category, starts_at, ticket_price, seats_available"
            " FROM events WHERE id = :id"
        ),
        {"id": event_id},
    ).one()


@pytest.mark.parametrize(
    "elapsed",
    [
        pytest.param(timedelta(minutes=30), id="starts_exactly_now"),
        pytest.param(timedelta(minutes=31), id="started_a_minute_ago"),
    ],
)
def test_EVT_58_update_of_started_event_is_rejected(
    client, admin_headers, create_event, original, clock, db, elapsed
):
    # Starts 30 minutes from now, so the clock can pass it within the 60-minute token lifetime.
    starts_at = (clock.now() + timedelta(minutes=30)).isoformat()
    event = create_event({**original, "starts_at": starts_at})
    before = stored_row(db, event["id"])
    clock.advance(elapsed)

    response = update(client, admin_headers, event["id"], replacement(clock))

    assert response.status_code == 409
    assert error_code(response) == "EVENT_ALREADY_STARTED"
    assert stored_row(db, event["id"]) == before


def test_AUTH_16_non_admin_cannot_update_and_state_is_unchanged(
    client, admin_headers, user_headers, create_event, original, clock
):
    event = create_event(original)

    response = update(client, user_headers, event["id"], replacement(clock))

    assert response.status_code == 403
    assert error_code(response) == "FORBIDDEN"
    assert listed(client, admin_headers)[event["id"]] == event


def test_AUTH_12_update_without_token_is_rejected(
    client, admin_headers, create_event, original, clock
):
    event = create_event(original)

    response = update(client, {}, event["id"], replacement(clock))

    assert response.status_code == 401
    assert error_code(response) == "UNAUTHORIZED"
    assert listed(client, admin_headers)[event["id"]] == event


@pytest.mark.parametrize(
    "missing", ["event_code", "name", "venue", "category", "starts_at", "ticket_price"]
)
def test_EVT_55_update_requires_full_replacement(
    client, admin_headers, create_event, original, clock, missing
):
    event = create_event(original)
    body = {field: value for field, value in replacement(clock).items() if field != missing}

    response = update(client, admin_headers, event["id"], body)

    assert response.status_code == 422
    assert error_code(response) == "VALIDATION_ERROR"
    assert listed(client, admin_headers)[event["id"]] == event


BLANK_TEXT_CASES = [
    pytest.param(field, blank, id=f"{field}-{label}")
    for field in ("event_code", "name", "venue", "category")
    for label, blank in (("empty", ""), ("spaces", "   "))
]


@pytest.mark.parametrize(("field", "blank"), BLANK_TEXT_CASES)
def test_EVT_54_update_rejects_blank_text_field_like_create(
    client_showing_500s, admin_headers, create_event, original, clock, db, field, blank
):
    event = create_event(original)
    before = stored_row(db, event["id"])

    response = update(
        client_showing_500s, admin_headers, event["id"], {**replacement(clock), field: blank}
    )

    assert (response.status_code, error_code(response)) == (422, "VALIDATION_ERROR")
    assert stored_row(db, event["id"]) == before


@pytest.mark.parametrize("field", FIELDS)
def test_EVT_54_update_text_field_at_max_length_is_accepted(
    client_showing_500s, admin_headers, create_event, original, clock, field
):
    event = create_event(original)
    at_max = text_of_length(field, MAX_LENGTHS[field])

    response = update(
        client_showing_500s, admin_headers, event["id"], {**replacement(clock), field: at_max}
    )

    assert (response.status_code, response.json().get(field)) == (200, at_max)


@pytest.mark.parametrize("field", FIELDS)
def test_EVT_54_update_rejects_overlong_text_field_like_create(
    client_showing_500s, admin_headers, create_event, original, clock, db, field
):
    event = create_event(original)
    before = stored_row(db, event["id"])
    too_long = text_of_length(field, MAX_LENGTHS[field] + 1)

    response = update(
        client_showing_500s, admin_headers, event["id"], {**replacement(clock), field: too_long}
    )

    assert (response.status_code, error_code(response)) == (422, "VALIDATION_ERROR")
    assert stored_row(db, event["id"]) == before


@pytest.mark.parametrize("field", FIELDS)
def test_EVT_54_update_trims_max_length_value_with_surrounding_spaces(
    client_showing_500s, admin_headers, create_event, original, clock, field
):
    event = create_event(original)
    at_max = text_of_length(field, MAX_LENGTHS[field])
    padded = f"  {at_max}  "

    response = update(
        client_showing_500s, admin_headers, event["id"], {**replacement(clock), field: padded}
    )

    assert (response.status_code, response.json().get(field)) == (200, at_max)


def test_EVT_06_update_removes_surrounding_spaces_before_storage(
    client, admin_headers, create_event, original, clock, db
):
    event = create_event(original)
    padded = {
        **replacement(clock),
        "event_code": "  ROCK-02\t",
        "name": "  Rock Night Reloaded  ",
        "venue": "\tRiverside Park ",
        "category": " festival  ",
    }

    response = update(client, admin_headers, event["id"], padded)

    assert response.status_code == 200
    stored = stored_row(db, event["id"])
    assert (stored.event_code, stored.name, stored.venue, stored.category) == (
        "ROCK-02",
        "Rock Night Reloaded",
        "Riverside Park",
        "festival",
    )


@pytest.mark.parametrize("price", ["10.999", "0.001", "5.505"])
def test_EVT_54_update_rejects_price_with_too_many_decimals_like_create(
    client, admin_headers, create_event, original, clock, db, price
):
    event = create_event(original)
    before = stored_row(db, event["id"])

    response = update(
        client, admin_headers, event["id"], {**replacement(clock), "ticket_price": price}
    )

    assert (response.status_code, error_code(response)) == (422, "VALIDATION_ERROR")
    assert stored_row(db, event["id"]) == before


@pytest.mark.parametrize("price", ["10", "10.5", "10.50", "0.00"])
def test_EVT_54_update_accepts_price_with_up_to_two_decimals(
    client, admin_headers, create_event, original, clock, db, price
):
    event = create_event(original)

    response = update(
        client, admin_headers, event["id"], {**replacement(clock), "ticket_price": price}
    )

    assert response.status_code == 200
    assert stored_row(db, event["id"]).ticket_price == Decimal(price)


@pytest.mark.parametrize("literal", PRICES_AS_JSON_NUMBERS)
def test_EVT_54_update_rejects_price_sent_as_json_number_like_create(
    client, admin_headers, create_event, original, clock, db, literal
):
    event = create_event(original)
    before = stored_row(db, event["id"])

    response = client.put(
        f"/api/events/{event['id']}",
        content=body_with_raw_number(replacement(clock), "ticket_price", literal),
        headers={**admin_headers, "Content-Type": "application/json"},
    )

    assert (response.status_code, error_code(response)) == (422, "VALIDATION_ERROR")
    assert stored_row(db, event["id"]) == before


def test_EVT_54_update_accepts_price_at_the_maximum(
    client_showing_500s, admin_headers, create_event, original, clock, db
):
    event = create_event(original)

    response = update(
        client_showing_500s,
        admin_headers,
        event["id"],
        {**replacement(clock), "ticket_price": "99999999.99"},
    )

    assert response.status_code == 200
    assert stored_row(db, event["id"]).ticket_price == Decimal("99999999.99")


@pytest.mark.parametrize(
    "price",
    [
        pytest.param("100000000.00", id="above_maximum"),
        pytest.param("-0.01", id="negative"),  # EVT-11 on update
    ],
)
def test_EVT_54_update_rejects_price_out_of_range_like_create(
    client_showing_500s, admin_headers, create_event, original, clock, db, price
):
    event = create_event(original)
    before = stored_row(db, event["id"])

    response = update(
        client_showing_500s,
        admin_headers,
        event["id"],
        {**replacement(clock), "ticket_price": price},
    )

    assert (response.status_code, error_code(response)) == (422, "VALIDATION_ERROR")
    assert stored_row(db, event["id"]) == before


def booked_event(client, user_headers, create_event, original) -> dict:
    event = create_event(original)
    booked = client.post(
        f"/api/events/{event['id']}/book", headers=user_headers, json={"tickets": 2}
    )
    assert booked.status_code == 201
    return event


def stored_bookings(db: Session, event_id: str):
    query = text("SELECT id, status, tickets FROM bookings WHERE event_id = :id ORDER BY id")
    return db.execute(query, {"id": event_id}).all()


@pytest.mark.parametrize(
    "offset",
    [
        pytest.param(timedelta(0), id="exactly_now"),
        pytest.param(timedelta(seconds=-1), id="one_second_ago"),
    ],
)
def test_EVT_60_update_start_time_with_bookings_requires_future(
    client, admin_headers, user_headers, create_event, original, clock, db, offset
):
    event = booked_event(client, user_headers, create_event, original)
    before = (stored_row(db, event["id"]), stored_bookings(db, event["id"]))
    body = {**replacement(clock), "starts_at": (clock.now() + offset).isoformat()}

    response = update(client, admin_headers, event["id"], body)

    assert (response.status_code, error_code(response)) == (422, "EVENT_IN_PAST")
    assert (stored_row(db, event["id"]), stored_bookings(db, event["id"])) == before


def test_EVT_60_start_time_with_bookings_can_move_to_a_later_future_time(
    client, admin_headers, user_headers, create_event, original, clock, db
):
    event = booked_event(client, user_headers, create_event, original)
    bookings_before = stored_bookings(db, event["id"])
    later = clock.now() + timedelta(days=30)

    response = update(
        client, admin_headers, event["id"], {**replacement(clock), "starts_at": later.isoformat()}
    )

    assert response.status_code == 200
    assert stored_row(db, event["id"]).starts_at == later
    assert stored_bookings(db, event["id"]) == bookings_before
