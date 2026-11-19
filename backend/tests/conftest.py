from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.platform.modules import ModuleSpec
from app.platform.settings import PlatformSettings

SettingsFactory = Callable[..., PlatformSettings]


@pytest.fixture
def make_settings() -> SettingsFactory:
    def factory(**overrides: Any) -> PlatformSettings:
        values: dict[str, Any] = {
            "environment": "test",
            "database_url": "sqlite://",
            "log_json": False,
            "log_level": "WARNING",
        }
        values.update(overrides)
        return PlatformSettings(_env_file=None, **values)

    return factory


@pytest.fixture
def make_client(make_settings: SettingsFactory) -> Iterator[Callable[..., TestClient]]:
    clients: list[TestClient] = []

    def factory(catalog: tuple[ModuleSpec, ...] = (), **overrides: Any) -> TestClient:
        app = create_app(make_settings(**overrides), module_catalog=catalog)
        client = TestClient(app, raise_server_exceptions=False)
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client: Callable[..., TestClient]) -> TestClient:
    return make_client()
