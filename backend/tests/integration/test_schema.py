"""DATA-01..03: the schema Alembic builds on PostgreSQL.

DATA-01 migrates a throwaway schema inside the test database and drops it afterwards.
DATA-02/03 read information_schema of the test database, which the `engine` fixture has
itself migrated to head from an empty schema. Nothing here touches the dev database.
"""

from collections.abc import Iterator

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import Engine, text

from tests.conftest import BACKEND_DIR

SCRATCH_SCHEMA = "data01_scratch"


def alembic_config_for(url: str) -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    config.attributes["configure_logger"] = False
    return config


@pytest.fixture
def empty_schema(engine: Engine) -> Iterator[str]:
    """A brand-new, empty schema; every connection to the returned URL works only inside it."""
    with engine.begin() as connection:
        connection.execute(text(f"DROP SCHEMA IF EXISTS {SCRATCH_SCHEMA} CASCADE"))
        connection.execute(text(f"CREATE SCHEMA {SCRATCH_SCHEMA}"))
    url = engine.url.update_query_dict({"options": f"-csearch_path={SCRATCH_SCHEMA}"})
    try:
        yield url.render_as_string(hide_password=False)
    finally:
        with engine.begin() as connection:
            connection.execute(text(f"DROP SCHEMA {SCRATCH_SCHEMA} CASCADE"))


def tables_in(engine: Engine, schema: str) -> set[str]:
    query = text("SELECT table_name FROM information_schema.tables WHERE table_schema = :s")
    with engine.connect() as connection:
        return set(connection.execute(query, {"s": schema}).scalars())


def test_DATA_01_migrations_upgrade_from_empty_database(engine: Engine, empty_schema: str):
    assert tables_in(engine, SCRATCH_SCHEMA) == set()
    config = alembic_config_for(empty_schema)

    command.upgrade(config, "head")

    assert tables_in(engine, SCRATCH_SCHEMA) == {"users", "events", "bookings", "alembic_version"}
    with engine.connect() as connection:
        version = connection.scalar(
            text(f"SELECT version_num FROM {SCRATCH_SCHEMA}.alembic_version")
        )
    assert version == ScriptDirectory.from_config(config).get_current_head()


def columns(engine: Engine, where: str) -> set[tuple]:
    query = text(
        "SELECT table_name, column_name, data_type, numeric_precision, numeric_scale "
        f"FROM information_schema.columns WHERE table_schema = 'public' AND {where}"
    )
    with engine.connect() as connection:
        return {tuple(row) for row in connection.execute(query)}


def test_DATA_02_column_types_for_money_and_time(engine: Engine):
    money = {("events", "ticket_price"), ("bookings", "unit_price"), ("bookings", "total_price")}

    numeric_columns = columns(engine, "data_type = 'numeric'")
    timestamp_columns = columns(engine, "data_type LIKE 'timestamp%'")

    assert {(t, c, p, s) for t, c, _, p, s in numeric_columns} == {
        (table, column, 10, 2) for table, column in money
    }
    assert timestamp_columns, "expected timestamp columns"
    assert {data_type for _, _, data_type, _, _ in timestamp_columns} == {
        "timestamp with time zone"
    }


def test_DATA_03_schema_constraints_exist(engine: Engine):
    unique_columns = text(
        "SELECT kcu.column_name FROM information_schema.table_constraints tc "
        "JOIN information_schema.key_column_usage kcu "
        "  ON kcu.constraint_name = tc.constraint_name AND kcu.table_schema = tc.table_schema "
        "WHERE tc.table_schema = 'public' AND tc.table_name = 'events' "
        "  AND tc.constraint_type = 'UNIQUE'"
    )
    booking_foreign_keys = text(
        "SELECT ccu.table_name, rc.delete_rule FROM information_schema.referential_constraints rc "
        "JOIN information_schema.table_constraints tc "
        "  ON tc.constraint_name = rc.constraint_name AND tc.table_schema = rc.constraint_schema "
        "JOIN information_schema.constraint_column_usage ccu "
        "  ON ccu.constraint_name = rc.unique_constraint_name "
        "  AND ccu.table_schema = rc.unique_constraint_schema "
        "WHERE tc.table_schema = 'public' AND tc.table_name = 'bookings'"
    )
    with engine.connect() as connection:
        unique = set(connection.execute(unique_columns).scalars())
        foreign_keys = dict(connection.execute(booking_foreign_keys).all())

    assert "event_code" in unique
    assert set(foreign_keys) == {"users", "events"}
    assert foreign_keys["events"] == "RESTRICT"
