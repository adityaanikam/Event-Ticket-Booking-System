import base64
import json
from datetime import timedelta

import bcrypt
import pytest

from app.clock import FixedClock

EMAIL = "ada@example.com"
PASSWORD = "correct-horse-battery"
TOKEN_LIFETIME = timedelta(minutes=60)  # D-05


def register_and_login(client):
    registered = client.post("/api/auth/register", json={"email": EMAIL, "password": PASSWORD})
    assert registered.status_code == 201
    response = client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    return registered.json(), response


def jwt_claims(token: str) -> dict:
    """Reads the payload segment only; signature checks are covered by the AUTH-13 tests."""
    payload = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def test_AUTH_09_login_with_correct_credentials_returns_token(client):
    _, response = register_and_login(client)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert len(body["access_token"].split(".")) == 3


def test_AUTH_17_token_identifies_user_and_role(client, clock: FixedClock):
    user, response = register_and_login(client)

    assert response.status_code == 200
    claims = jwt_claims(response.json()["access_token"])
    assert claims == {
        "sub": user["id"],
        "role": "user",
        "exp": int((clock.now() + TOKEN_LIFETIME).timestamp()),
    }


def login(client, email: str, password: str):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_AUTH_10_wrong_password_is_rejected(client):
    register_and_login(client)

    response = login(client, EMAIL, "wrong-password")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"
    assert "access_token" not in response.json()


def test_AUTH_11_unknown_email_gives_same_error_as_wrong_password(client):
    register_and_login(client)

    wrong_password = login(client, EMAIL, "wrong-password")
    unknown_email = login(client, "nobody@example.com", PASSWORD)

    assert (unknown_email.status_code, unknown_email.json()) == (
        wrong_password.status_code,
        wrong_password.json(),
    )
    assert unknown_email.status_code == 401


@pytest.mark.parametrize(
    "too_long",
    [
        pytest.param("a" * 73, id="73_ascii_chars_73_bytes"),
        pytest.param("€" * 25, id="25_euro_signs_75_bytes"),
    ],
)
def test_AUTH_10_password_longer_than_72_bytes_gets_the_wrong_password_response(
    client_showing_500s, too_long
):
    register_and_login(client_showing_500s)
    wrong_password = login(client_showing_500s, EMAIL, "wrong-password")

    response = login(client_showing_500s, EMAIL, too_long)

    assert (response.status_code, response.json()) == (401, wrong_password.json())
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_AUTH_10_a_72_byte_password_logs_in_but_one_more_byte_does_not(client_showing_500s):
    password = "€" * 24  # exactly 72 bytes in UTF-8 (D-50)
    registered = client_showing_500s.post(
        "/api/auth/register", json={"email": EMAIL, "password": password}
    )
    assert registered.status_code == 201

    exact = login(client_showing_500s, EMAIL, password)
    # bcrypt would silently ignore the extra byte, so this must be refused, not accepted.
    one_byte_more = login(client_showing_500s, EMAIL, password + "x")

    assert exact.status_code == 200
    assert (one_byte_more.status_code, one_byte_more.json()["error"]["code"]) == (
        401,
        "INVALID_CREDENTIALS",
    )


def test_AUTH_20_unknown_email_costs_one_password_check(client, monkeypatch):
    # Without it an unknown email answers far sooner than a wrong password (D-65).
    checked_hashes = []
    real_checkpw = bcrypt.checkpw

    def recording_checkpw(password: bytes, password_hash: bytes) -> bool:
        checked_hashes.append(password_hash)
        return real_checkpw(password, password_hash)

    monkeypatch.setattr(bcrypt, "checkpw", recording_checkpw)

    response = login(client, "nobody@example.com", PASSWORD)

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"
    assert [password_hash[:7] for password_hash in checked_hashes] == [b"$2b$04$"]  # test cost


@pytest.mark.parametrize("email", [EMAIL, "nobody@example.com"], ids=["known", "unknown"])
def test_AUTH_21_password_with_a_lone_surrogate_is_invalid_credentials(client_showing_500s, email):
    register_and_login(client_showing_500s)
    # Sent as raw JSON with a \ud800 escape: the client cannot encode the character itself.
    body = json.dumps({"email": email, "password": "wrong-password\ud800"})

    response = client_showing_500s.post(
        "/api/auth/login", content=body, headers={"Content-Type": "application/json"}
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"
