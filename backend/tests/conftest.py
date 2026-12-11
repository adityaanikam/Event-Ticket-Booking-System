"""Shared fixtures.

- `db`: a session inside a transaction that is rolled back after each test. Use it by default.
- `committed_db`: a session factory whose data is really committed, for multi-connection tests.
  Tables are truncated afterwards.
- `clock`: a FixedClock; move it with `clock.advance(...)`.
- `client`: a TestClient whose requests use the `db` session and the `clock`.
"""

from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, make_url, text
from sqlalchemy.orm import Session, sessionmaker

from app.clock import FixedClock
from app.config import Settings, get_settings
from app.db import make_engine, make_session_factory
from app.dependencies import get_session
from app.main import create_app

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_TEST_NOW = datetime(2026, 6, 1, 12, 0, tzinfo=UTC)


@pytest.fixture(scope="session")
def test_settings() -> Settings:
    settings = get_settings()
    database_name = make_url(settings.test_database_url).database or ""
    if not database_name.endswith("_test"):
        raise RuntimeError(
            f"Refusing to run: test database '{database_name}' must end in '_test' "
            "because the suite drops and recreates its schema."
        )
    return settings.model_copy(
        update={
            "database_url": settings.test_database_url,
            "jwt_secret": SecretStr("test-only-signing-secret-at-least-32-bytes-long"),
            "access_token_minutes": 60,
            "bcrypt_rounds": 4,  # bcrypt's minimum: fast hashing in tests only
        }
    )


@pytest.fixture(scope="session")
def engine(test_settings: Settings) -> Iterator[Engine]:
    """Test database engine, migrated to head once per test session from an empty schema."""
    engine = make_engine(test_settings.database_url)
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))

    alembic_config = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_config.set_main_option(
        "sqlalchemy.url",
        engine.url.render_as_string(hide_password=False).replace("%", "%%"),
    )
    alembic_config.attributes["configure_logger"] = False
    command.upgrade(alembic_config, "head")

    yield engine
    engine.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    """A session whose work is rolled back after the test, even if the code under test commits.

    `join_transaction_mode="create_savepoint"` turns the code's commit() and rollback() into
    savepoint operations, so the outer transaction stays open until we roll it back here.
    """
    connection = engine.connect()
    outer_transaction = connection.begin()
    session = Session(
        bind=connection,
        join_transaction_mode="create_savepoint",
        expire_on_commit=False,
    )
    try:
        yield session
    finally:
        session.close()
        outer_transaction.rollback()
        connection.close()


@pytest.fixture
def committed_db(engine: Engine) -> Iterator[sessionmaker[Session]]:
    """A session factory for multi-connection tests.

    Each `with committed_db() as session:` opens its own connection, so give each worker
    thread its own session. Setup data must be committed to be visible to the workers.
    Every table except alembic_version is truncated afterwards.
    """
    try:
        yield make_session_factory(engine)
    finally:
        _truncate_all_tables(engine)


def _truncate_all_tables(engine: Engine) -> None:
    with engine.begin() as connection:
        table_names = connection.execute(
            text(
                "SELECT quote_ident(tablename) FROM pg_tables "
                "WHERE schemaname = 'public' AND tablename <> 'alembic_version'"
            )
        ).scalars().all()
        if table_names:
            connection.execute(
                text(f"TRUNCATE TABLE {', '.join(table_names)} RESTART IDENTITY CASCADE")
            )


@pytest.fixture
def clock() -> FixedClock:
    return FixedClock(DEFAULT_TEST_NOW)


@pytest.fixture
def client(test_settings: Settings, db: Session, clock: FixedClock) -> Iterator[TestClient]:
    app = create_app(settings=test_settings, clock=clock)

    def use_test_session() -> Iterator[Session]:
        yield db

    app.dependency_overrides[get_session] = use_test_session
    with TestClient(app) as test_client:
        yield test_client
