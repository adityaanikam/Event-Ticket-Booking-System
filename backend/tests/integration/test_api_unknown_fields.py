"""API-06 / D-52: every JSON body except register rejects unknown fields (register: AUTH-08)."""

from datetime import timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock
from tests.integration.conftest import PASSWORD


def every_row(db: Session) -> tuple:
    """Users, events and bookings as stored: an accepted request would change at least one."""
    return tuple(
        db.execute(text(f"SELECT * FROM {table} ORDER BY id")).all()
        for table in ("users", "events", "bookings")
    )


def event_body(clock: FixedClock) -> dict:
    return {
        "event_code": "JAZZ-01",
        "name": "Jazz Evening",
        "venue": "Blue Room",
        "category": "concert",
        "starts_at": (clock.now() + timedelta(days=5)).isoformat(),
        "ticket_price": "15.00",
    }


@pytest.mark.parametrize(
    ("method", "path", "headers_of", "body_of"),
    [
        pytest.param(
            "POST",
            "/api/auth/login",
            None,
            lambda clock: {"email": "user@example.com", "password": PASSWORD, "remember_me": True},
            id="login",
        ),
        pytest.param(
            "POST",
            "/api/events",
            "admin",
            lambda clock: {**event_body(clock), "seats_available": 10, "colour": "red"},
            id="create_event",
        ),
        pytest.param(
            "PUT",
            "/api/events/{event_id}",
            "admin",
            lambda clock: {**event_body(clock), "colour": "red"},
            id="update_event",
        ),
        pytest.param(
            "POST",
            "/api/events/{event_id}/add-seats",
            "admin",
            lambda clock: {"seats": 5, "reason": "extra row"},
            id="add_seats",
        ),
        pytest.param(
            "POST",
            "/api/events/{event_id}/book",
            "user",
            lambda clock: {"tickets": 1, "status": "cancelled"},
            id="book_with_status",
        ),
        pytest.param(
            "POST",
            "/api/events/{event_id}/book",
            "user",
            lambda clock: {"tickets": 1, "total_price": "0.01"},
            id="book_with_total_price",
        ),
    ],
)
def test_API_06_unknown_body_fields(
    client,
    admin_headers,
    user_headers,
    create_event,
    clock,
    db,
    method,
    path,
    headers_of,
    body_of,
):
    event = create_event()
    headers = {"admin": admin_headers, "user": user_headers, None: {}}[headers_of]
    before = every_row(db)

    response = client.request(
        method, path.format(event_id=event["id"]), headers=headers, json=body_of(clock)
    )

    assert (response.status_code, response.json().get("error", {}).get("code")) == (
        422,
        "VALIDATION_ERROR",
    )
    assert every_row(db) == before


@pytest.mark.parametrize("path", ["/api/events", "/api/bookings/me"])
def test_API_06_unknown_query_parameters_are_rejected(client, user_headers, path):
    response = client.get(path, headers=user_headers, params={"colour": "red"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("path", ["/api/events", "/api/events/search", "/api/bookings/me"])
def test_AUTH_12_missing_token_wins_over_unknown_query_parameter(client, path):
    response = client.get(path, params={"colour": "red"})

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
