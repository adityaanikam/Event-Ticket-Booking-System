"""`python -m app.cli seed-admin`, run in-process so it can use the rolled-back test session."""

import pytest
from sqlalchemy.orm import Session

from app.cli import main
from tests.integration.test_seed_admin import EMAIL, PASSWORD, users


def run_seed_admin(db: Session) -> int:
    return main(["seed-admin"], session_factory=lambda: db)


def test_AUTH_18_cli_seed_admin_reads_credentials_from_environment(db: Session, monkeypatch):
    monkeypatch.setenv("ADMIN_EMAIL", EMAIL)
    monkeypatch.setenv("ADMIN_PASSWORD", PASSWORD)

    exit_code = run_seed_admin(db)

    assert exit_code == 0
    assert users(db) == [(EMAIL, True, True)]


@pytest.mark.parametrize(
    "environment",
    [
        {"ADMIN_PASSWORD": PASSWORD},
        {"ADMIN_EMAIL": "   ", "ADMIN_PASSWORD": PASSWORD},
        {"ADMIN_EMAIL": EMAIL},
        {"ADMIN_EMAIL": EMAIL, "ADMIN_PASSWORD": ""},
    ],
    ids=["email-missing", "email-blank", "password-missing", "password-blank"],
)
def test_AUTH_18_cli_seed_admin_fails_without_credentials(db: Session, monkeypatch, environment):
    monkeypatch.delenv("ADMIN_EMAIL", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    for name, value in environment.items():
        monkeypatch.setenv(name, value)

    exit_code = run_seed_admin(db)

    assert exit_code != 0
    assert users(db) == []
