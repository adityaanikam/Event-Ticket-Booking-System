"""CORS (D-48 = B): the frontend runs on its own origin, configured by FRONTEND_ORIGIN."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.clock import FixedClock
from app.config import Settings
from app.main import create_app

# Not the default, so the test proves the configured value is used.
FRONTEND_ORIGIN = "https://tickets-frontend.example.test"


@pytest.fixture
def cors_client(test_settings: Settings, clock: FixedClock) -> Iterator[TestClient]:
    settings = test_settings.model_copy(update={"frontend_origin": FRONTEND_ORIGIN})
    with TestClient(create_app(settings=settings, clock=clock)) as client:
        yield client


def preflight(client: TestClient, origin: str):
    return client.options(
        "/api/events",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )


def test_CORS_01_preflight_from_the_frontend_origin_is_allowed(cors_client):
    response = preflight(cors_client, FRONTEND_ORIGIN)

    allowed_origin = response.headers.get("access-control-allow-origin")
    assert (response.status_code, allowed_origin) == (200, FRONTEND_ORIGIN)


OTHER_ORIGIN = "https://evil.example.test"


@pytest.mark.parametrize(
    "send",
    [
        pytest.param(lambda client: preflight(client, OTHER_ORIGIN), id="preflight"),
        pytest.param(
            lambda client: client.get("/api/events", headers={"Origin": OTHER_ORIGIN}),
            id="normal_request",
        ),
    ],
)
def test_CORS_02_other_origins_get_no_allow_origin_header(cors_client, send):
    response = send(cors_client)

    assert "access-control-allow-origin" not in response.headers
