import uuid

import bcrypt
from sqlalchemy import text
from sqlalchemy.orm import Session

EMAIL = "ada@example.com"
PASSWORD = "correct-horse-battery"


def register(client, email: str = EMAIL, password: str = PASSWORD):
    return client.post("/api/auth/register", json={"email": email, "password": password})


def stored_users(db: Session):
    return db.execute(text("SELECT id, email, password_hash, is_admin FROM users")).all()


def test_AUTH_01_register_with_valid_data_creates_user(client, db: Session):
    response = register(client)

    assert response.status_code == 201
    body = response.json()
    assert uuid.UUID(body["id"])
    assert body["email"] == EMAIL
    assert body["is_admin"] is False
    [user] = stored_users(db)
    assert (str(user.id), user.email, user.is_admin) == (body["id"], EMAIL, False)


def test_AUTH_02_password_is_stored_hashed(client, db: Session):
    response = register(client)

    assert response.status_code == 201
    [user] = stored_users(db)
    assert user.password_hash != PASSWORD
    assert bcrypt.checkpw(PASSWORD.encode(), user.password_hash.encode())


def test_AUTH_03_register_response_never_contains_password_fields(client, db: Session):
    response = register(client)

    assert response.status_code == 201
    [user] = stored_users(db)
    assert not any("password" in key for key in response.json())
    assert PASSWORD not in response.text
    assert user.password_hash not in response.text
