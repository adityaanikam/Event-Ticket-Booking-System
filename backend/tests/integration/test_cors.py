"""CORS (D-48 = B): the frontend runs on its own origin, configured by FRONTEND_ORIGIN."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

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


def settings_from_env_only(monkeypatch, frontend_origin: str | None) -> Settings:
    """Settings as the app loads them at startup, ignoring any local backend/.env."""
    if frontend_origin is None:
        monkeypatch.delenv("FRONTEND_ORIGIN", raising=False)
    else:
        monkeypatch.setenv("FRONTEND_ORIGIN", frontend_origin)
    return Settings(_env_file=None)


@pytest.mark.parametrize(
    "bad_origin",
    [
        pytest.param("*", id="wildcard"),
        pytest.param("", id="empty"),
        pytest.param("   ", id="whitespace_only"),
    ],
)
def test_CORS_03_wildcard_or_empty_frontend_origin_is_rejected(monkeypatch, bad_origin):
    with pytest.raises(ValidationError):
        settings_from_env_only(monkeypatch, bad_origin)


@pytest.mark.parametrize(
    ("configured", "expected"),
    [
        pytest.param(None, "http://localhost:5173", id="default"),
        pytest.param(FRONTEND_ORIGIN, FRONTEND_ORIGIN, id="https_origin"),
    ],
)
def test_CORS_03_default_and_real_origins_still_load(monkeypatch, configured, expected):
    assert settings_from_env_only(monkeypatch, configured).frontend_origin == expected
