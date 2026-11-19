from collections.abc import Callable, Iterator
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

SettingsFactory = Callable[..., PlatformSettings]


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
def make_settings() -> SettingsFactory:
    def factory(auth: dict[str, Any] | None = None, **overrides: Any) -> PlatformSettings:
        values: dict[str, Any] = {
            "environment": "test",
            "database_url": "sqlite://",
            "log_json": False,
            "log_level": "WARNING",
            "auth": AuthSettings(_env_file=None, **{"secret_key": TEST_SECRET, **(auth or {})}),
        }
        values.update(overrides)
        return PlatformSettings(_env_file=None, **values)

    return factory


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
