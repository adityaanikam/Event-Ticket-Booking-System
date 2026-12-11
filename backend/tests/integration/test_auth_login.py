import base64
import json
from datetime import timedelta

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
