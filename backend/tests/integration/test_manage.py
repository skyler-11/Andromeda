"""The create-superadmin operator command."""

import io
from pathlib import Path

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import manage
from app.platform.auth.models import User
from app.platform.auth.passwords import verify_password
from app.platform.database import Base
from tests.helpers import PASSWORD


@pytest.fixture
def database_url(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> str:
    url = f"sqlite:///{tmp_path / 'cli.db'}"
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    engine.dispose()
    monkeypatch.setenv("APP_DATABASE_URL", url)
    return url


def _run(monkeypatch: pytest.MonkeyPatch, password: str, *args: str) -> int:
    monkeypatch.setattr("sys.stdin", io.StringIO(password + "\n"))
    return manage.main(["create-superadmin", "--password-stdin", *args])


def _users(url: str) -> list[User]:
    engine = create_engine(url)
    try:
        with Session(engine) as session:
            return list(session.scalars(select(User)))
    finally:
        engine.dispose()


def test_creates_normalized_super_admin(
    database_url: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert _run(monkeypatch, PASSWORD, "--username", " Root ") == 0

    [user] = _users(database_url)
    assert (user.username, user.display_name, user.role) == ("root", "root", "SUPER_ADMIN")
    assert verify_password(user.password_hash, PASSWORD)
    assert PASSWORD not in capsys.readouterr().out


@pytest.mark.parametrize(
    ("password", "username", "expected"),
    [("short", "root", 2), (PASSWORD, "   ", 2)],
)
def test_rejects_invalid_input(
    database_url: str,
    monkeypatch: pytest.MonkeyPatch,
    password: str,
    username: str,
    expected: int,
) -> None:
    assert _run(monkeypatch, password, "--username", username) == expected
    assert _users(database_url) == []


def test_duplicate_username_fails(
    database_url: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert _run(monkeypatch, PASSWORD, "--username", "root") == 0

    assert _run(monkeypatch, PASSWORD, "--username", "root") == 1
    assert "root" in capsys.readouterr().err
    assert len(_users(database_url)) == 1


def test_if_no_users_creates_first_admin_then_skips_without_prompting(
    database_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert _run(monkeypatch, PASSWORD, "--username", "root", "--if-no-users") == 0

    def fail_prompt(_prompt: str = "") -> str:
        raise AssertionError("must not prompt once accounts exist")

    monkeypatch.setattr("getpass.getpass", fail_prompt)
    assert manage.main(["create-superadmin", "--username", "other", "--if-no-users"]) == 0
    assert [user.username for user in _users(database_url)] == ["root"]
