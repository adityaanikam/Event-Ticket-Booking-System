import pytest
from fastapi.testclient import TestClient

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
