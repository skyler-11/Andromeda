"""Synchronous SQLAlchemy engine and per-request sessions (see ARCHITECTURE.md §6)."""

from collections.abc import Iterator
from pathlib import Path

from fastapi import Request
from sqlalchemy import MetaData, create_engine, make_url, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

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


class Database:
    def __init__(self, url: str) -> None:
        parsed = make_url(url)
        is_sqlite = parsed.get_backend_name() == "sqlite"
        in_memory = is_sqlite and parsed.database in (None, "", ":memory:")
        if is_sqlite and not in_memory and parsed.database:
            Path(parsed.database).parent.mkdir(parents=True, exist_ok=True)

        if in_memory:
            self.engine = create_engine(
                url, connect_args={"check_same_thread": False}, poolclass=StaticPool
            )
        elif is_sqlite:
            self.engine = create_engine(url, connect_args={"check_same_thread": False})
        else:
            self.engine = create_engine(url, pool_pre_ping=True)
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
    """One session per request. Use from sync (`def`) routes so the work runs in the threadpool."""
    with get_database(request).session_factory() as session:
        yield session
