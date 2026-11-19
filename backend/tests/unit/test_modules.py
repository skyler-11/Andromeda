from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app.platform.modules import ModuleConfigError, resolve_modules
from app.platform.settings import PlatformSettings
from tests import demo_module
from tests.demo_module import DEMO, NEEDS_DEMO

ClientFactory = Callable[..., TestClient]
CATALOG = (DEMO, NEEDS_DEMO)


@pytest.fixture(autouse=True)
def _reset_events(monkeypatch: pytest.MonkeyPatch) -> None:
    demo_module.events.clear()
    monkeypatch.delenv("DEMO_PORT", raising=False)
    monkeypatch.delenv("DEMO_SECRET", raising=False)


def test_disabled_module_loads_no_settings_and_registers_nothing(
    make_client: ClientFactory,
) -> None:
    # DemoSettings has required fields with no env values; loading it would fail startup.
    client = make_client(catalog=CATALOG)

    assert client.get("/api/v1/demo/square", params={"value": 3}).status_code == 404
    assert client.get("/api/v1/meta").json()["data"]["modules"] == []
    assert demo_module.events == []


def test_enabled_module_registers_routes_and_runs_lifespan(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("DEMO_PORT", "8025")
    monkeypatch.setenv("DEMO_SECRET", "s")
    client = make_client(catalog=CATALOG, modules=["demo"])

    assert client.get("/api/v1/demo/square", params={"value": 3}).json()["data"] == 9
    assert client.get("/api/v1/meta").json()["data"]["modules"] == ["demo"]
    client.__exit__(None, None, None)
    assert demo_module.events == ["register:8025", "start", "stop"]


def test_unknown_module_fails_startup() -> None:
    with pytest.raises(ModuleConfigError, match="Unknown module.*typo.*Available: demo"):
        resolve_modules(["typo"], CATALOG)


def test_duplicate_module_fails_startup() -> None:
    with pytest.raises(ModuleConfigError, match="listed more than once"):
        resolve_modules(["needs-demo", "needs-demo"], CATALOG)


def test_missing_prerequisite_fails_startup() -> None:
    with pytest.raises(ModuleConfigError, match="'needs-demo' requires module\\(s\\) demo"):
        resolve_modules(["needs-demo"], CATALOG)


def test_invalid_module_settings_fail_without_leaking_values(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DEMO_PORT", "leaky-secret-value")

    with pytest.raises(ModuleConfigError) as raised:
        resolve_modules(["demo"], CATALOG)

    message = str(raised.value)
    assert "'demo' is enabled but its settings are invalid" in message
    assert "port" in message and "secret" in message
    assert "leaky-secret-value" not in message


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("", []), ("demo", ["demo"]), (" demo , needs-demo ,", ["demo", "needs-demo"])],
)
def test_app_modules_env_is_comma_separated(
    monkeypatch: pytest.MonkeyPatch, raw: str, expected: list[str]
) -> None:
    monkeypatch.setenv("APP_MODULES", raw)

    assert PlatformSettings(_env_file=None).modules == expected
