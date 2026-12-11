"""Checks that committed_db gives each thread its own connection and really commits."""

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import text
from sqlalchemy.orm import Session, sessionmaker


def test_committed_db_gives_each_thread_its_own_connection(committed_db: sessionmaker[Session]):
    def backend_pid(_: int) -> int:
        with committed_db() as session:
            pid = session.execute(text("SELECT pg_backend_pid(), pg_sleep(0.2)")).first()[0]
            return pid

    with ThreadPoolExecutor(max_workers=3) as pool:
        pids = list(pool.map(backend_pid, range(3)))

    assert len(set(pids)) == 3


def test_committed_db_setup_data_is_visible_to_other_threads(
    committed_db: sessionmaker[Session],
):
    with committed_db() as session:
        session.execute(text("CREATE TABLE commit_probe (value int)"))
        session.execute(text("INSERT INTO commit_probe VALUES (42)"))
        session.commit()

    def read_value() -> int:
        with committed_db() as session:
            return session.execute(text("SELECT value FROM commit_probe")).scalar_one()

    try:
        with ThreadPoolExecutor(max_workers=1) as pool:
            assert pool.submit(read_value).result() == 42
    finally:
        with committed_db() as session:
            session.execute(text("DROP TABLE commit_probe"))
            session.commit()
