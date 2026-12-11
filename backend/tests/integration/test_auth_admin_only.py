"""Admin-only access, exercised through a route that exists only in these tests.

The route uses the same `require_admin` dependency the real admin endpoints (create, update,
delete, add-seats) will use. It records each call, so a rejection can prove the handler never ran.
"""

from typing import Annotated

import pytest
from fastapi import Depends
from sqlalchemy.orm import Session

from app.api.security import require_admin
from app.services.admin_seed import seed_admin

ADMIN_PATH = "/api/_test/admin-only"
PASSWORD = "correct-horse-battery"


@pytest.fixture
def handler_calls() -> list[str]:
    return []


@pytest.fixture
def admin_client(client, handler_calls):
    @client.app.post(ADMIN_PATH)
    def admin_only(_admin: Annotated[object, Depends(require_admin)]) -> dict[str, bool]:
        handler_calls.append("called")
        return {"ok": True}

    return client


def login(client, email: str) -> str:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    return response.json()["access_token"]


def user_token(client) -> str:
    client.post("/api/auth/register", json={"email": "user@example.com", "password": PASSWORD})
    return login(client, "user@example.com")


def admin_token(client, db: Session) -> str:
    seed_admin(db, email="admin@example.com", password=PASSWORD)
    return login(client, "admin@example.com")


def call(client, token: str):
    return client.post(ADMIN_PATH, headers={"Authorization": f"Bearer {token}"})


def test_AUTH_16_non_admin_is_forbidden_and_handler_does_not_run(admin_client, handler_calls):
    response = call(admin_client, user_token(admin_client))

    assert response.status_code == 403
    assert response.json().get("error", {}).get("code") == "FORBIDDEN"
    assert handler_calls == []


def test_AUTH_16_admin_is_allowed(admin_client, db: Session, handler_calls):
    response = call(admin_client, admin_token(admin_client, db))

    assert (response.status_code, response.json()) == (200, {"ok": True})
    assert handler_calls == ["called"]
