"""Admin-only access, exercised through a route that exists only in these tests.

The route uses the same `require_admin` dependency the real admin endpoints (create, update,
delete, add-seats) will use. It records each call, so a rejection can prove the handler never ran.
"""

from typing import Annotated

import pytest
from fastapi import Depends

from app.api.security import require_admin

ADMIN_PATH = "/api/_test/admin-only"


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


def call(client, headers: dict[str, str]):
    return client.post(ADMIN_PATH, headers=headers)


def test_AUTH_16_non_admin_is_forbidden_and_handler_does_not_run(
    admin_client, user_headers, handler_calls
):
    response = call(admin_client, user_headers)

    assert response.status_code == 403
    assert response.json().get("error", {}).get("code") == "FORBIDDEN"
    assert handler_calls == []


def test_AUTH_16_admin_is_allowed(admin_client, admin_headers, handler_calls):
    response = call(admin_client, admin_headers)

    assert (response.status_code, response.json()) == (200, {"ok": True})
    assert handler_calls == ["called"]
