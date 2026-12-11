"""Token checks on protected endpoints, exercised through a route that exists only in these tests.

No real protected endpoint exists yet; the route uses the same `get_current_user` dependency the
real ones will use, so these tests cover every protected endpoint.
"""

import base64
import json
from datetime import timedelta
from typing import Annotated

import jwt
import pytest
from fastapi import Depends
from sqlalchemy import text

from app.api.security import get_current_user
from app.clock import FixedClock

PROTECTED_PATH = "/api/_test/protected"
EMAIL = "ada@example.com"
PASSWORD = "correct-horse-battery"


@pytest.fixture
def protected_client(client):
    @client.app.get(PROTECTED_PATH)
    def protected(_user: Annotated[object, Depends(get_current_user)]) -> dict[str, bool]:
        return {"ok": True}

    return client


def valid_token(client) -> str:
    client.post("/api/auth/register", json={"email": EMAIL, "password": PASSWORD})
    response = client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    return response.json()["access_token"]


def call(client, token: str | None):
    headers = {} if token is None else {"Authorization": f"Bearer {token}"}
    return client.get(PROTECTED_PATH, headers=headers)


def error_of(response) -> tuple[int, str | None]:
    return response.status_code, response.json().get("error", {}).get("code")


def b64url(data: dict) -> str:
    return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=").decode()


def claims_of(token: str) -> dict:
    payload = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def test_AUTH_12_valid_token_reaches_the_endpoint(protected_client):
    response = call(protected_client, valid_token(protected_client))

    assert (response.status_code, response.json()) == (200, {"ok": True})


def test_AUTH_12_missing_token_is_rejected(protected_client):
    response = call(protected_client, None)

    assert error_of(response) == (401, "UNAUTHORIZED")


def tampered_payload(token: str) -> str:
    header, _, signature = token.split(".")
    return f"{header}.{b64url({**claims_of(token), 'role': 'admin'})}.{signature}"


def signed_with_other_secret(token: str) -> str:
    return jwt.encode(claims_of(token), "some-other-secret-that-is-at-least-32-bytes", "HS256")


def unsigned_alg_none(token: str) -> str:
    return f"{b64url({'alg': 'none', 'typ': 'JWT'})}.{b64url(claims_of(token))}."


@pytest.mark.parametrize(
    "forge",
    [lambda _: "not-a-jwt", tampered_payload, signed_with_other_secret, unsigned_alg_none],
    ids=["malformed", "tampered-payload", "wrong-secret", "alg-none"],
)
def test_AUTH_13_tampered_token_is_rejected(protected_client, forge):
    response = call(protected_client, forge(valid_token(protected_client)))

    assert error_of(response) == (401, "UNAUTHORIZED")


def test_AUTH_14_expired_token_is_rejected(protected_client, clock: FixedClock):
    token = valid_token(protected_client)

    clock.advance(timedelta(minutes=60, seconds=1))

    assert error_of(call(protected_client, token)) == (401, "UNAUTHORIZED")


def test_AUTH_15_token_for_unknown_user_is_rejected(protected_client, db):
    token = valid_token(protected_client)
    db.execute(text("DELETE FROM users WHERE email = :email"), {"email": EMAIL})

    assert error_of(call(protected_client, token)) == (401, "UNAUTHORIZED")
