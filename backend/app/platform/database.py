"""Synchronous SQLAlchemy engine and per-request sessions (see ARCHITECTURE.md §6)."""

import re
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import Request
from sqlalchemy import (
    TIMESTAMP,
    Dialect,
    Engine,
    MetaData,
    create_engine,
    event,
    make_url,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy.types import TypeDecorator

from app.platform.constants import DatabaseErrors
from app.platform.oracle_client import init_thick_mode
from app.platform.settings import DatabaseSettings

# Deterministic constraint names keep migrations reviewable and portable to Oracle.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def utcnow() -> datetime:
    return datetime.now(UTC)


class UtcDateTime(TypeDecorator[datetime]):
    """Stores naive UTC and returns aware UTC, so SQLite and Oracle behave the same."""

    impl = TIMESTAMP
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("UtcDateTime requires a timezone-aware datetime")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: Any, dialect: Dialect) -> datetime | None:
        return None if value is None else value.replace(tzinfo=UTC)


class ReadOnlyDatabaseError(RuntimeError):
    """A write was attempted through a `Database` opened with `read_only=True`."""


# A read-only connection runs only statements that start with one of these words. SQLite and
# PostgreSQL also enforce read-only in the database itself; for Oracle, also connect with an
# account that has only SELECT grants.
_READ_ONLY_STATEMENTS = frozenset({"SELECT", "WITH", "SHOW", "EXPLAIN", "PRAGMA", "VALUES"})
_LEADING_NOISE = re.compile(r"^(?:\s+|--[^\n]*\n?|/\*.*?\*/|\()*", re.DOTALL)


def _first_word(statement: str) -> str:
    rest = _LEADING_NOISE.sub("", statement, count=1)
    match = re.match(r"[A-Za-z]+", rest)
    return match.group(0).upper() if match else ""


def _install_read_only_guard(engine: Engine) -> None:
    dialect = engine.dialect.name

    @event.listens_for(engine, "connect")
    def _read_only_session(dbapi_connection: Any, _record: Any) -> None:
        statement = {
            "sqlite": "PRAGMA query_only = ON",
            "postgresql": "SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY",
        }.get(dialect)
        if statement is not None:
            cursor = dbapi_connection.cursor()
            cursor.execute(statement)
            cursor.close()
            # PostgreSQL undoes a SET when its transaction rolls back, so keep it.
            dbapi_connection.commit()

    @event.listens_for(engine, "before_cursor_execute")
    def _refuse_writes(
        _conn: Any, _cursor: Any, statement: str, _params: Any, context: Any, _many: bool
    ) -> None:
        writes = context is not None and (
            context.isinsert or context.isupdate or context.isdelete or context.isddl
        )
        if writes or _first_word(statement) not in _READ_ONLY_STATEMENTS:
            raise ReadOnlyDatabaseError(DatabaseErrors.READ_ONLY.format(statement=statement[:80]))


def _enable_sqlite_foreign_keys(engine: Engine, *, wal: bool) -> None:
    @event.listens_for(engine, "connect")
    def _configure(dbapi_connection: Any, _record: Any) -> None:
        cursor = dbapi_connection.cursor()
        # SQLite leaves foreign keys unchecked unless each connection asks; Oracle and
        # PostgreSQL always check them, so development must too.
        cursor.execute("PRAGMA foreign_keys = ON")
        if wal:
            # Readers no longer wait for a writer; the setting is stored in the file.
            cursor.execute("PRAGMA journal_mode = WAL")
        cursor.close()


class Database:
    """The engine and session factory for one database.

    `read_only=True` suits a second database the app only reads, such as another system's
    tables: every write is refused, and its own small pool keeps it from starving the main one.
    """

    def __init__(
        self, url: str, options: DatabaseSettings | None = None, *, read_only: bool = False
    ) -> None:
        options = options or DatabaseSettings(_env_file=None)
        parsed = make_url(url)
        is_sqlite = parsed.get_backend_name() == "sqlite"
        in_memory = is_sqlite and parsed.database in (None, "", ":memory:")
        if is_sqlite and not in_memory and parsed.database:
            Path(parsed.database).parent.mkdir(parents=True, exist_ok=True)

        if in_memory:
            self.engine = create_engine(
                url, connect_args={"check_same_thread": False}, poolclass=StaticPool
            )
        else:
            connect_args: dict[str, Any] = {}
            if is_sqlite:
                connect_args = {
                    "check_same_thread": False,
                    "timeout": options.sqlite_busy_timeout_ms / 1000,
                }
            elif parsed.get_backend_name() == "oracle" and options.oracle_thick_mode:
                init_thick_mode(options.oracle_client_dir)
            self.engine = create_engine(
                url,
                connect_args=connect_args,
                pool_size=options.pool_size,
                max_overflow=options.max_overflow,
                pool_timeout=options.pool_timeout_seconds,
                pool_recycle=options.pool_recycle_seconds or -1,
                pool_pre_ping=True,
            )
        if is_sqlite:
            _enable_sqlite_foreign_keys(self.engine, wal=not in_memory and not read_only)
        if read_only:
            _install_read_only_guard(self.engine)
        self.session_factory = sessionmaker(self.engine, expire_on_commit=False)

    def ping(self) -> bool:
        try:
            with self.engine.connect() as connection:
                connection.execute(text("SELECT 1 FROM DUAL" if self._is_oracle else "SELECT 1"))
            return True
        except Exception:
            return False

    @property
    def _is_oracle(self) -> bool:
        return self.engine.dialect.name == "oracle"

    def dispose(self) -> None:
        self.engine.dispose()


def get_database(request: Request) -> Database:
    database: Database = request.app.state.database
    return database


def get_session(request: Request) -> Iterator[Session]:
    """One session per request. Use from sync (`def`) routes so the work runs in the threadpool.

    Services commit their own writes; anything uncommitted is rolled back when the request ends.
    """
    with get_database(request).session_factory() as session:
        try:
            yield session
        except Exception:
            session.rollback()
            raise
