import itertools
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from argon2 import PasswordHasher
from fastapi import APIRouter
from fastapi.testclient import TestClient

from app.main import create_app
from app.platform.auth import passwords
from app.platform.database import Base
from app.platform.modules import ModuleSpec
from app.platform.settings import AuthSettings, PlatformSettings
from tests.helpers import TEST_SECRET, FakeClock, https_client
from tests.postgres import POSTGRES_URL, PostgresDatabases

SettingsFactory = Callable[..., PlatformSettings]


@pytest.fixture(autouse=True)
def no_log_file(monkeypatch: pytest.MonkeyPatch) -> None:
    # The default writes backend/logs/; tests that need a log file pass log_dir=tmp_path.
    monkeypatch.setenv("APP_LOG_DIR", "")


@pytest.fixture(autouse=True)
def fast_password_hashing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        passwords, "hasher", PasswordHasher(time_cost=1, memory_cost=8, parallelism=1)
    )
    passwords._dummy_hash.cache_clear()


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def make_settings(tmp_path: Path) -> Iterator[SettingsFactory]:
    databases = itertools.count()
    postgres = PostgresDatabases(POSTGRES_URL) if POSTGRES_URL else None

    def factory(auth: dict[str, Any] | None = None, **overrides: Any) -> PlatformSettings:
        database = tmp_path / f"test-{next(databases)}.db"
        values: dict[str, Any] = {
            "environment": "test",
            # A file per app, not an in-memory database: module background jobs (email
            # delivery, audit retention) run in their own threads, and an in-memory database is
            # one shared connection, so their commits would interleave with a request's.
            "database_url": postgres.create() if postgres else f"sqlite:///{database.as_posix()}",
            "log_json": False,
            "log_level": "WARNING",
            # Individual tests turn rate limiting on; most sign in many times in a row.
            "rate_limit_enabled": False,
            # Backup tests turn this on; otherwise every app would back up its database at startup.
            "backup_enabled": False,
            "auth": AuthSettings(_env_file=None, **{"secret_key": TEST_SECRET, **(auth or {})}),
        }
        values.update(overrides)
        return PlatformSettings(_env_file=None, **values)

    yield factory
    if postgres:
        postgres.drop_all()


@pytest.fixture
def make_client(
    make_settings: SettingsFactory, clock: FakeClock
) -> Iterator[Callable[..., TestClient]]:
    clients: list[TestClient] = []

    def factory(
        catalog: tuple[ModuleSpec, ...] = (),
        routers: tuple[APIRouter, ...] = (),
        **overrides: Any,
    ) -> TestClient:
        app = create_app(make_settings(**overrides), module_catalog=catalog)
        for router in routers:
            app.include_router(router, prefix=app.state.settings.api_prefix)
        Base.metadata.create_all(app.state.database.engine)
        app.state.auth.clock = clock
        client = https_client(app)
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client: Callable[..., TestClient]) -> TestClient:
    return make_client()
