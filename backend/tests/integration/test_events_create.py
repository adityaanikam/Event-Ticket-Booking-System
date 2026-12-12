import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock
from tests.integration.event_text_limits import FIELDS, MAX_LENGTHS, text_of_length
from tests.integration.json_numbers import PRICES_AS_JSON_NUMBERS, body_with_raw_number

STARTS_AT = datetime(2026, 7, 1, 18, 30, tzinfo=UTC)  # a month after the test clock's now

VALID_EVENT = {
    "event_code": "ROCK-2026",
    "name": "Rock Night",
    "venue": "City Arena",
    "category": "concert",
    "starts_at": "2026-07-01T18:30:00Z",
    "ticket_price": "49.99",
    "seats_available": 100,
}


def create_event(client, headers, **overrides):
    return client.post("/api/events", json={**VALID_EVENT, **overrides}, headers=headers)


def stored_events(db: Session):
    return db.execute(
        text(
            "SELECT id, event_code, name, venue, category, starts_at, ticket_price,"
            " seats_available, created_at FROM events"
        )
    ).all()


def test_EVT_01_admin_creates_event(client, admin_headers, db: Session, clock: FixedClock):
    response = create_event(client, admin_headers)

    assert response.status_code == 201
    body = response.json()
    assert uuid.UUID(body["id"])
    assert datetime.fromisoformat(body["starts_at"]) == STARTS_AT
    assert body == {**VALID_EVENT, "id": body["id"], "starts_at": body["starts_at"]}
    [event] = stored_events(db)
    assert (str(event.id), event.starts_at, event.ticket_price, event.created_at) == (
        body["id"],
        STARTS_AT,
        Decimal("49.99"),
        clock.now(),
    )


def test_EVT_04_event_code_is_stored_trimmed_and_upper_cased(client, admin_headers, db: Session):
    response = create_event(client, admin_headers, event_code="  rock-2026 ")

    assert (response.status_code, response.json().get("event_code")) == (201, "ROCK-2026")
    assert [event.event_code for event in stored_events(db)] == ["ROCK-2026"]


def test_EVT_07_category_is_stored_trimmed_and_lower_cased(client, admin_headers, db: Session):
    response = create_event(client, admin_headers, category="  Concert ")

    assert (response.status_code, response.json().get("category")) == (201, "concert")
    assert [event.category for event in stored_events(db)] == ["concert"]


def error_of(response) -> tuple[int, str | None]:
    return response.status_code, response.json().get("error", {}).get("code")


def test_EVT_03_duplicate_code_on_create_is_rejected_and_no_event_is_created(
    client, admin_headers, db: Session
):
    assert create_event(client, admin_headers).status_code == 201

    response = create_event(client, admin_headers, name="Another Night")

    assert error_of(response) == (409, "EVENT_CODE_TAKEN")
    assert [(event.event_code, event.name) for event in stored_events(db)] == [
        ("ROCK-2026", "Rock Night")
    ]


@pytest.mark.parametrize("duplicate_code", ["rock-2026", "  ROCK-2026  ", " Rock-2026"])
def test_EVT_04_code_differing_only_in_case_is_a_duplicate(
    client, admin_headers, db: Session, duplicate_code
):
    assert create_event(client, admin_headers, event_code="ROCK-2026").status_code == 201

    response = create_event(client, admin_headers, event_code=duplicate_code)

    assert error_of(response) == (409, "EVENT_CODE_TAKEN")
    assert len(stored_events(db)) == 1


def assert_rejected_and_nothing_stored(response, db: Session) -> None:
    assert error_of(response) == (422, "VALIDATION_ERROR")
    assert stored_events(db) == []


@pytest.mark.parametrize("category", ["", "   "], ids=["empty", "whitespace"])
def test_EVT_07_invalid_category_is_rejected(client, admin_headers, db: Session, category):
    response = create_event(client, admin_headers, category=category)

    assert_rejected_and_nothing_stored(response, db)


def test_EVT_08_naive_datetime_is_rejected(client, admin_headers, db: Session):
    response = create_event(client, admin_headers, starts_at="2026-07-01T18:30:00")

    assert_rejected_and_nothing_stored(response, db)


def test_EVT_11_negative_price_is_rejected(client, admin_headers, db: Session):
    response = create_event(client, admin_headers, ticket_price="-0.01")

    assert_rejected_and_nothing_stored(response, db)


@pytest.mark.parametrize(
    "seats", [-1, 1.5, True, False], ids=["negative", "fractional", "true", "false"]
)
def test_EVT_13_non_integer_or_negative_seats_are_rejected(
    client, admin_headers, db: Session, seats
):
    response = create_event(client, admin_headers, seats_available=seats)

    assert_rejected_and_nothing_stored(response, db)


@pytest.mark.parametrize(
    "offset",
    [
        pytest.param(timedelta(0), id="exactly_now"),
        pytest.param(timedelta(seconds=-1), id="one_second_ago"),
        pytest.param(timedelta(days=-30), id="last_month"),
    ],
)
def test_EVT_10_event_cannot_be_scheduled_in_the_past(
    client, admin_headers, db: Session, clock: FixedClock, offset
):
    response = create_event(
        client, admin_headers, starts_at=(clock.now() + offset).isoformat()
    )

    assert error_of(response) == (422, "EVENT_IN_PAST")
    assert stored_events(db) == []


def test_AUTH_16_non_admin_cannot_create_and_state_is_unchanged(
    client, user_headers, db: Session
):
    response = create_event(client, user_headers)

    assert error_of(response) == (403, "FORBIDDEN")
    assert stored_events(db) == []


def test_AUTH_12_create_without_token_is_rejected(client, db: Session):
    response = create_event(client, {})

    assert error_of(response) == (401, "UNAUTHORIZED")
    assert stored_events(db) == []


BLANK_TEXT_CASES = [
    pytest.param(field, blank, id=f"{field}-{label}")
    for field in ("event_code", "name", "venue", "category")
    for label, blank in (("empty", ""), ("spaces", "   "))
]


@pytest.mark.parametrize(("field", "blank"), BLANK_TEXT_CASES)
def test_EVT_06_blank_required_text_field_is_rejected(
    client_showing_500s, admin_headers, db: Session, field, blank
):
    response = create_event(client_showing_500s, admin_headers, **{field: blank})

    assert_rejected_and_nothing_stored(response, db)


@pytest.mark.parametrize("field", FIELDS)
def test_EVT_14_text_field_at_max_length_is_accepted(client_showing_500s, admin_headers, field):
    at_max = text_of_length(field, MAX_LENGTHS[field])

    response = create_event(client_showing_500s, admin_headers, **{field: at_max})

    assert (response.status_code, response.json().get(field)) == (201, at_max)


@pytest.mark.parametrize("field", FIELDS)
def test_EVT_14_overlong_text_fields_are_rejected(
    client_showing_500s, admin_headers, db: Session, field
):
    too_long = text_of_length(field, MAX_LENGTHS[field] + 1)

    response = create_event(client_showing_500s, admin_headers, **{field: too_long})

    assert_rejected_and_nothing_stored(response, db)


@pytest.mark.parametrize("field", FIELDS)
def test_EVT_14_max_length_value_with_surrounding_spaces_is_trimmed_and_accepted(
    client_showing_500s, admin_headers, field
):
    at_max = text_of_length(field, MAX_LENGTHS[field])

    response = create_event(client_showing_500s, admin_headers, **{field: f"  {at_max}  "})

    assert (response.status_code, response.json().get(field)) == (201, at_max)


def test_EVT_06_surrounding_spaces_are_removed_before_storage(client, admin_headers, db: Session):
    response = create_event(
        client,
        admin_headers,
        event_code="  ROCK-2026\t",
        name="  Rock Night  ",
        venue="\tCity Arena ",
        category=" concert  ",
    )

    assert response.status_code == 201
    [stored] = stored_events(db)
    assert (stored.event_code, stored.name, stored.venue, stored.category) == (
        "ROCK-2026",
        "Rock Night",
        "City Arena",
        "concert",
    )


TOO_MANY_DECIMALS = [pytest.param(price, id=price) for price in ("10.999", "0.001", "5.505")]
VALID_PRICES = [pytest.param(price, id=price) for price in ("10", "10.5", "10.50", "0.00")]


@pytest.mark.parametrize("price", TOO_MANY_DECIMALS)
def test_EVT_12_price_with_too_many_decimals_is_rejected(
    client, admin_headers, db: Session, price
):
    response = create_event(client, admin_headers, ticket_price=price)

    assert_rejected_and_nothing_stored(response, db)


@pytest.mark.parametrize("price", VALID_PRICES)  # 0.00 is allowed: free events (D-21)
def test_EVT_12_price_with_up_to_two_decimals_is_accepted(
    client, admin_headers, db: Session, price
):
    response = create_event(client, admin_headers, ticket_price=price)

    assert response.status_code == 201
    assert [event.ticket_price for event in stored_events(db)] == [Decimal(price)]


@pytest.mark.parametrize("literal", PRICES_AS_JSON_NUMBERS)
def test_EVT_12_price_sent_as_json_number_is_rejected(
    client, admin_headers, db: Session, literal
):
    response = client.post(
        "/api/events",
        content=body_with_raw_number(VALID_EVENT, "ticket_price", literal),
        headers={**admin_headers, "Content-Type": "application/json"},
    )

    assert_rejected_and_nothing_stored(response, db)


MAX_PRICE = "99999999.99"  # the largest value NUMERIC(10,2) can hold


def test_EVT_12_price_at_the_maximum_is_accepted(client_showing_500s, admin_headers, db: Session):
    response = create_event(client_showing_500s, admin_headers, ticket_price=MAX_PRICE)

    assert response.status_code == 201
    assert [event.ticket_price for event in stored_events(db)] == [Decimal(MAX_PRICE)]


def test_EVT_12_price_above_the_maximum_is_rejected(
    client_showing_500s, admin_headers, db: Session
):
    response = create_event(client_showing_500s, admin_headers, ticket_price="100000000.00")

    assert_rejected_and_nothing_stored(response, db)


MAX_SEATS = 100_000  # D-51


@pytest.mark.parametrize(
    "seats",
    [pytest.param(0, id="zero"), pytest.param(MAX_SEATS, id="maximum")],  # 0 allowed: D-20
)
def test_EVT_13_seats_from_zero_to_the_maximum_are_accepted(
    client_showing_500s, admin_headers, db: Session, seats
):
    response = create_event(client_showing_500s, admin_headers, seats_available=seats)

    assert response.status_code == 201
    assert [event.seats_available for event in stored_events(db)] == [seats]


@pytest.mark.parametrize(
    "seats",
    [
        pytest.param(MAX_SEATS + 1, id="one_above_maximum"),
        pytest.param(3_000_000_000, id="above_database_integer"),
    ],
)
def test_EVT_13_seats_above_the_maximum_are_rejected(
    client_showing_500s, admin_headers, db: Session, seats
):
    response = create_event(client_showing_500s, admin_headers, seats_available=seats)

    assert_rejected_and_nothing_stored(response, db)


def test_EVT_02_each_event_gets_a_unique_id(client, admin_headers, db: Session):
    first = create_event(client, admin_headers, event_code="ROCK-2026")
    second = create_event(client, admin_headers, event_code="JAZZ-2026")

    assert (first.status_code, second.status_code) == (201, 201)
    assert first.json()["id"] != second.json()["id"]
    assert len({event.id for event in stored_events(db)}) == 2
