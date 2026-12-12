import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

SECRET_DETAIL = "password_hash=$2b$12$abc and a token eyJhbGciOi"


def error_of(response) -> tuple[int, str | None]:
    """(status, error code); a body that is not JSON has no error code."""
    try:
        body = response.json()
    except ValueError:
        return response.status_code, None
    return response.status_code, body.get("error", {}).get("code")


@pytest.mark.parametrize(
    ("method", "path", "expected"),
    [
        pytest.param("GET", "/api/no-such-route", (404, "NOT_FOUND"), id="unknown_route"),
        pytest.param("PATCH", "/api/events", (405, "METHOD_NOT_ALLOWED"), id="wrong_method"),
    ],
)
def test_API_01_all_errors_use_the_standard_shape(client, method, path, expected):
    response = client.request(method, path)

    assert error_of(response) == expected
    assert set(response.json()["error"]) == {"code", "message"}


def test_API_02_unexpected_error_hides_internals(client):
    def explode() -> None:
        raise RuntimeError(SECRET_DETAIL)

    client.app.add_api_route("/api/test-only/explode", explode)  # stands in for any bug
    with TestClient(client.app, raise_server_exceptions=False) as raw_client:
        response = raw_client.get("/api/test-only/explode")

    assert error_of(response) == (500, "INTERNAL_ERROR")
    assert SECRET_DETAIL not in response.text
    assert "Traceback" not in response.text


def stored_row_counts(db) -> tuple[int, int]:
    return tuple(
        db.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
        for table in ("events", "bookings")
    )


@pytest.mark.parametrize(
    ("method", "path", "body", "headers_of"),
    [
        pytest.param("PUT", "/api/events/not-a-uuid", "event", "admin", id="update_event"),
        pytest.param("DELETE", "/api/events/not-a-uuid", None, "admin", id="delete_event"),
        pytest.param(
            "POST", "/api/events/not-a-uuid/add-seats", {"seats": 5}, "admin", id="add_seats"
        ),
        pytest.param("POST", "/api/events/not-a-uuid/book", {"tickets": 1}, "user", id="book"),
        pytest.param("POST", "/api/bookings/not-a-uuid/cancel", None, "user", id="cancel"),
    ],
)
def test_API_05_malformed_path_id(
    client, admin_headers, user_headers, create_event, db, method, path, body, headers_of
):
    event = create_event()
    if body == "event":  # a valid body, so only the id can be at fault
        body = {key: event[key] for key in ("event_code", "name", "venue", "category")}
        body |= {"starts_at": event["starts_at"], "ticket_price": event["ticket_price"]}
    before = stored_row_counts(db)
    headers = {"admin": admin_headers, "user": user_headers}[headers_of]

    response = client.request(method, path, headers=headers, json=body)

    assert error_of(response) == (422, "VALIDATION_ERROR")
    assert response.json()["error"]["message"].startswith("path.")
    assert stored_row_counts(db) == before
