"""Oracle thick mode finds Instant Client, or says where it looked."""

import sys
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from app.platform import oracle_client
from app.platform.settings import DatabaseSettings, PlatformSettings


@pytest.fixture
def fake_oracledb(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, Any]]:
    calls: list[dict[str, Any]] = []
    module = SimpleNamespace(
        is_thin_mode=lambda: not calls,
        init_oracle_client=lambda **kwargs: calls.append(kwargs),
    )
    monkeypatch.setitem(sys.modules, "oracledb", module)
    monkeypatch.delenv("ORACLE_HOME", raising=False)
    monkeypatch.setenv("PATH", "")
    monkeypatch.setattr(sys, "platform", "win32")
    return calls


def test_the_client_is_found_under_oracle_home(
    fake_oracledb: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    (tmp_path / "bin").mkdir()
    (tmp_path / "bin" / "oci.dll").touch()
    monkeypatch.setenv("ORACLE_HOME", str(tmp_path))

    oracle_client.init_thick_mode(None)
    oracle_client.init_thick_mode(None)

    assert fake_oracledb == [{"lib_dir": str(tmp_path / "bin")}]


def test_a_missing_client_names_the_folders_searched(
    fake_oracledb: list[dict[str, Any]], tmp_path: Path
) -> None:
    with pytest.raises(RuntimeError, match="APP_DB_ORACLE_CLIENT_DIR") as raised:
        oracle_client.init_thick_mode(tmp_path)

    assert str(tmp_path) in str(raised.value)
    assert fake_oracledb == []


def test_linux_leaves_the_search_to_the_system_library_path(
    fake_oracledb: list[dict[str, Any]], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sys, "platform", "linux")

    oracle_client.init_thick_mode(None)

    assert fake_oracledb == [{}]


def test_thick_mode_needs_an_oracle_database() -> None:
    with pytest.raises(ValueError, match="APP_DB_ORACLE_THICK_MODE"):
        PlatformSettings(
            _env_file=None,
            database_url="sqlite:///./data/app.db",
            db=DatabaseSettings(_env_file=None, oracle_thick_mode=True),
        )
