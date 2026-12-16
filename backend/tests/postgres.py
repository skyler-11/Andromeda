"""Run the suite against PostgreSQL by setting ANDROMEDA_TEST_POSTGRES_URL to a server URL.

The account needs CREATEDB: each app under test gets its own empty database, dropped after the
test. Example: postgresql+psycopg://postgres@127.0.0.1:5432/postgres
"""

import os
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, make_url

POSTGRES_URL = os.environ.get("ANDROMEDA_TEST_POSTGRES_URL", "").strip()

sqlite_only = pytest.mark.skipif(bool(POSTGRES_URL), reason="exercises SQLite-only behavior")


class PostgresDatabases:
    def __init__(self, server_url: str) -> None:
        self._url = make_url(server_url)
        self._admin = create_engine(self._url, isolation_level="AUTOCOMMIT")
        self._created: list[str] = []

    def create(self) -> str:
        name = f"andromeda_test_{uuid4().hex[:16]}"
        with self._admin.connect() as connection:
            connection.exec_driver_sql(f'CREATE DATABASE "{name}"')
        self._created.append(name)
        return self._url.set(database=name).render_as_string(hide_password=False)

    def drop_all(self) -> None:
        with self._admin.connect() as connection:
            for name in self._created:
                # FORCE closes connections a test left open (PostgreSQL 13+).
                connection.exec_driver_sql(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
        self._admin.dispose()
