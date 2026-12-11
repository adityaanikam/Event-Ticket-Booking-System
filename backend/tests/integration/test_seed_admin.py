import bcrypt
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.services.admin_seed import seed_admin

EMAIL = "admin@example.com"
PASSWORD = "admin-password-1"


def users(db: Session) -> list[tuple[str, bool, bool]]:
    """(email, is_admin, PASSWORD still verifies) for every stored user."""
    rows = db.execute(text("SELECT email, is_admin, password_hash FROM users")).all()
    return [
        (row.email, row.is_admin, bcrypt.checkpw(PASSWORD.encode(), row.password_hash.encode()))
        for row in rows
    ]


def test_AUTH_18_seed_admin_creates_admin_user(db: Session):
    seed_admin(db, email=EMAIL, password=PASSWORD)

    assert users(db) == [(EMAIL, True, True)]


def test_AUTH_18_running_seed_admin_twice_creates_no_duplicate(db: Session):
    seed_admin(db, email=EMAIL, password=PASSWORD)

    seed_admin(db, email=EMAIL.upper(), password="a-different-password")

    assert users(db) == [(EMAIL, True, True)]


def test_AUTH_18_seed_admin_promotes_existing_user_and_keeps_password(client, db: Session):
    client.post("/api/auth/register", json={"email": EMAIL, "password": PASSWORD})

    seed_admin(db, email=EMAIL, password="a-different-password")

    assert users(db) == [(EMAIL, True, True)]
