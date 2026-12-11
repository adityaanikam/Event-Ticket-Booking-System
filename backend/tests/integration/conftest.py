"""Login fixtures shared by integration tests that call protected endpoints."""

import pytest
from sqlalchemy.orm import Session

from app.config import Settings
from app.services.admin_seed import seed_admin

PASSWORD = "correct-horse-battery"


def bearer(client, email: str) -> dict[str, str]:
    response = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin_headers(client, db: Session, test_settings: Settings) -> dict[str, str]:
    seed_admin(
        db,
        email="admin@example.com",
        password=PASSWORD,
        bcrypt_rounds=test_settings.bcrypt_rounds,
    )
    return bearer(client, "admin@example.com")


@pytest.fixture
def user_headers(client) -> dict[str, str]:
    client.post("/api/auth/register", json={"email": "user@example.com", "password": PASSWORD})
    return bearer(client, "user@example.com")
