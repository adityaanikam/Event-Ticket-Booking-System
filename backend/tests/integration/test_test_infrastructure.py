"""Checks that the shared fixtures behave as documented in tests/conftest.py."""

from sqlalchemy import Engine, text
from sqlalchemy.orm import Session

from app.clock import FixedClock


def test_db_fixture_is_connected_to_the_test_database(db: Session):
    database_name = db.execute(text("SELECT current_database()")).scalar_one()

    assert database_name.endswith("_test")


def test_db_fixture_hides_committed_work_from_other_connections(db: Session, engine: Engine):
    db.execute(text("CREATE TABLE rollback_probe (id int)"))
    db.commit()

    with engine.connect() as other_connection:
        visible = other_connection.execute(
            text("SELECT to_regclass('public.rollback_probe')")
        ).scalar_one()

    assert visible is None


def test_database_is_migrated_to_head(db: Session):
    has_version_table = db.execute(
        text("SELECT to_regclass('public.alembic_version')")
    ).scalar_one()

    assert has_version_table is not None


def test_client_fixture_serves_the_app(client):
    response = client.get("/this-route-does-not-exist")

    assert response.status_code == 404


def test_client_fixture_uses_the_fixed_clock(client, clock: FixedClock):
    assert client.app.state.clock is clock
