"""Connection behavior: checked foreign keys, read-only databases and the 503 for outages.

These run on SQLite by default and on PostgreSQL when ANDROMEDA_TEST_POSTGRES_URL is set.
"""

import sqlite3
from collections.abc import Callable, Iterator
from typing import Annotated, Any

import pytest
from fastapi import APIRouter, Depends
from fastapi.testclient import TestClient
from sqlalchemy import Column, ForeignKey, Integer, MetaData, String, Table, insert, select, text
from sqlalchemy.exc import DBAPIError, IntegrityError, OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeoutError
from sqlalchemy.orm import Session

from app.platform.database import Database, ReadOnlyDatabaseError, get_session
from app.platform.errors import database_unavailable
from app.platform.settings import DatabaseSettings, PlatformSettings
from tests.postgres import sqlite_only

ClientFactory = Callable[..., TestClient]

metadata = MetaData()
teams = Table("teams", metadata, Column("id", Integer, primary_key=True))
members = Table(
    "members",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(50)),
    Column("team_id", ForeignKey("teams.id")),
)

probe = APIRouter(prefix="/probe")


@probe.get("")
def probe_database(session: Annotated[Session, Depends(get_session)]) -> dict[str, Any]:
    return {"one": session.scalar(text("SELECT 1"))}


@pytest.fixture
def database_url(make_settings: Callable[..., PlatformSettings]) -> str:
    return make_settings().database_url


@pytest.fixture
def database(database_url: str) -> Iterator[Database]:
    database = Database(database_url)
    metadata.create_all(database.engine)
    yield database
    database.dispose()


def test_foreign_keys_are_checked(database: Database) -> None:
    with database.engine.connect() as connection, pytest.raises(IntegrityError):
        connection.execute(insert(members).values(name="Ana", team_id=404))


@sqlite_only
def test_sqlite_files_use_write_ahead_logging(database: Database) -> None:
    with database.engine.connect() as connection:
        assert connection.exec_driver_sql("PRAGMA journal_mode").scalar() == "wal"


def test_a_read_only_database_reads_but_refuses_every_write(
    database: Database, database_url: str
) -> None:
    with database.engine.begin() as connection:
        connection.execute(insert(teams).values(id=1))
    reader = Database(database_url, read_only=True)
    try:
        with reader.engine.connect() as connection:
            assert connection.execute(select(teams.c.id)).scalars().all() == [1]
            with pytest.raises(ReadOnlyDatabaseError):
                connection.execute(insert(teams).values(id=2))
            with pytest.raises(ReadOnlyDatabaseError):
                connection.execute(text("/* tidy */ DELETE FROM teams"))
            # Passes the statement check, so the database's own read-only mode must stop it.
            with pytest.raises(DBAPIError):
                connection.execute(text("WITH gone AS (DELETE FROM teams RETURNING id) SELECT 1"))
    finally:
        reader.dispose()
    with database.engine.connect() as connection:
        assert connection.execute(select(teams.c.id)).scalars().all() == [1]


def test_a_full_pool_answers_503_with_a_retry_hint(make_client: ClientFactory) -> None:
    pool = DatabaseSettings(_env_file=None, pool_size=1, max_overflow=0, pool_timeout_seconds=1)
    client = make_client(routers=(probe,), db=pool)
    app: Any = client.app

    with app.state.database.engine.connect():
        busy = client.get("/api/v1/probe")
    after = client.get("/api/v1/probe")

    assert busy.status_code == 503
    assert busy.headers["Retry-After"] == "5"
    assert busy.json()["error"]["errorCode"] == "DATABASE_UNAVAILABLE"
    assert "QueuePool" not in busy.text
    assert after.status_code == 200


class _ServerDriverError(Exception):
    """Stands in for a PostgreSQL or Oracle driver error."""


@pytest.mark.parametrize(
    ("error", "unavailable"),
    [
        (PoolTimeoutError(), True),
        (OperationalError("SELECT 1", None, sqlite3.OperationalError("database is locked")), True),
        (OperationalError("SELECT 1", None, sqlite3.OperationalError("no such table: x")), False),
        (OperationalError("SELECT 1", None, _ServerDriverError("connection refused")), True),
        (IntegrityError("INSERT", None, _ServerDriverError("duplicate key")), False),
        (RuntimeError("not a database error"), False),
    ],
)
def test_only_failures_a_retry_can_fix_count_as_unavailable(
    error: Exception, unavailable: bool
) -> None:
    assert database_unavailable(error) is unavailable
