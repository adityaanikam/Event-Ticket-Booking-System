import uuid

import bcrypt
import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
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


def user_count(db: Session) -> int:
    return db.execute(text("SELECT count(*) FROM users")).scalar_one()


def error_of(response) -> tuple[int, str | None]:
    return response.status_code, response.json().get("error", {}).get("code")


def test_AUTH_04_duplicate_email_is_rejected_and_no_user_is_created(client, db: Session):
    assert register(client).status_code == 201

    response = register(client, password="another-password")

    assert error_of(response) == (409, "EMAIL_TAKEN")
    assert user_count(db) == 1


def test_AUTH_05_email_differing_only_in_case_is_treated_as_duplicate(client, db: Session):
    assert register(client, email="ada@example.com").status_code == 201

    response = register(client, email="ADA@Example.COM")

    assert error_of(response) == (409, "EMAIL_TAKEN")
    assert user_count(db) == 1


def test_AUTH_05_database_rejects_emails_differing_only_in_case(db: Session):
    insert = text(
        "INSERT INTO users (id, email, password_hash) VALUES (gen_random_uuid(), :email, 'x')"
    )
    db.execute(insert, {"email": "ada@example.com"})

    with pytest.raises(IntegrityError), db.begin_nested():
        db.execute(insert, {"email": "ADA@example.com"})

    assert user_count(db) == 1


@pytest.mark.parametrize(
    "body",
    [
        {"password": PASSWORD},
        {"email": "", "password": PASSWORD},
        {"email": "not-an-email", "password": PASSWORD},
        {"email": "ada@", "password": PASSWORD},
        {"email": "@example.com", "password": PASSWORD},
        {"email": "ada smith@example.com", "password": PASSWORD},
    ],
    ids=["missing", "empty", "no-at-sign", "no-domain", "no-local-part", "contains-space"],
)
def test_AUTH_06_invalid_email_is_rejected(client, db: Session, body):
    response = client.post("/api/auth/register", json=body)

    assert error_of(response) == (422, "VALIDATION_ERROR")
    assert user_count(db) == 0


@pytest.mark.parametrize(
    "body",
    [
        {"email": EMAIL},
        {"email": EMAIL, "password": ""},
        {"email": EMAIL, "password": "1234567"},
    ],
    ids=["missing", "empty", "seven-characters"],
)
def test_AUTH_07_weak_password_is_rejected(client, db: Session, body):
    response = client.post("/api/auth/register", json=body)

    assert error_of(response) == (422, "VALIDATION_ERROR")
    assert user_count(db) == 0


def test_AUTH_07_password_of_exactly_eight_characters_is_accepted(client, db: Session):
    response = register(client, password="12345678")

    assert response.status_code == 201
    assert user_count(db) == 1


@pytest.mark.parametrize(
    "extra_fields",
    [{"role": "admin"}, {"is_admin": True}, {"role": "admin", "is_admin": True}],
    ids=["role", "is_admin", "both"],
)
def test_AUTH_08_register_cannot_grant_admin_role(client, db: Session, extra_fields):
    response = client.post(
        "/api/auth/register", json={"email": EMAIL, "password": PASSWORD, **extra_fields}
    )

    assert (response.status_code, response.json()["is_admin"]) == (201, False)
    [user] = stored_users(db)
    assert user.is_admin is False


# D-50: bcrypt only uses the first 72 bytes, so longer passwords are refused, counted in UTF-8.
@pytest.mark.parametrize(
    "password",
    [
        pytest.param("a" * 73, id="73_ascii_chars_73_bytes"),
        pytest.param("€" * 25, id="25_euro_signs_75_bytes"),
    ],
)
def test_AUTH_07_password_longer_than_72_bytes_is_rejected(client_showing_500s, db, password):
    response = register(client_showing_500s, password=password)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert stored_users(db) == []


@pytest.mark.parametrize(
    "password",
    [
        pytest.param("a" * 72, id="72_ascii_chars_72_bytes"),
        pytest.param("€" * 24, id="24_euro_signs_72_bytes"),
    ],
)
def test_AUTH_07_password_of_exactly_72_bytes_is_accepted(client_showing_500s, db, password):
    response = register(client_showing_500s, password=password)

    assert response.status_code == 201
    [user] = stored_users(db)
    assert bcrypt.checkpw(password.encode(), user.password_hash.encode())
