"""The seed-demo operator command and the demo seeder hook, without any app feature."""

import io
import shutil
from argparse import Namespace
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app import manage
from app.platform.auth.models import Role, User
from app.platform.auth.passwords import verify_password
from app.platform.database import Base
from app.platform.demo import DEMO_ACCOUNTS, DemoContext, DemoSeed
from app.platform.modules import ModuleSpec, Registrar
from app.platform.ops.models import AppState
from app.platform.settings import PlatformSettings
from tests.helpers import PASSWORD

ALEMBIC_INI = Path(__file__).resolve().parents[2] / "alembic.ini"
SEED_KEY = "demo-seed-test"
ClientFactory = Callable[..., TestClient]


@pytest.fixture(scope="module")
def migrated_template(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """One database upgraded to head, copied for each test (upgrading is the slow part)."""
    path = tmp_path_factory.mktemp("seed") / "head.db"
    config = Config(ALEMBIC_INI, cmd_opts=Namespace(x=[]))
    config.set_main_option("sqlalchemy.url", f"sqlite:///{path.as_posix()}")
    config.attributes["configure_logger"] = False
    command.upgrade(config, "head")
    return path


@pytest.fixture
def database_url(migrated_template: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> str:
    path = tmp_path / "demo.db"
    shutil.copy(migrated_template, path)
    url = f"sqlite:///{path.as_posix()}"
    monkeypatch.setenv("APP_DATABASE_URL", url)
    monkeypatch.delenv("APP_ENVIRONMENT", raising=False)
    return url


def _seed(monkeypatch: pytest.MonkeyPatch, password: str = PASSWORD) -> int:
    monkeypatch.setattr("sys.stdin", io.StringIO(password + "\n"))
    return manage.main(["seed-demo", "--password-stdin"])


def _users(url: str) -> dict[str, User]:
    engine = create_engine(url)
    try:
        with Session(engine) as session:
            return {user.username: user for user in session.scalars(select(User))}
    finally:
        engine.dispose()


def _no_prompt(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail(_prompt: str = "") -> str:
        raise AssertionError("must not ask for a password")

    monkeypatch.setattr("getpass.getpass", fail)
    monkeypatch.setattr("sys.stdin", io.StringIO(""))


def test_creates_demo_accounts_in_every_state(
    database_url: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert _seed(monkeypatch) == 0

    users = _users(database_url)
    assert set(users) == {account.username for account in DEMO_ACCOUNTS}
    assert {user.role for user in users.values()} == {Role.ADMIN.value, Role.USER.value}
    assert [u.username for u in users.values() if not u.is_active] == ["demo.former"]
    assert [u.username for u in users.values() if u.must_change_password] == ["demo.newcomer"]
    assert all(u.email and u.email.endswith("@example.com") for u in users.values())
    assert all(verify_password(u.password_hash, PASSWORD) for u in users.values())
    out = capsys.readouterr().out
    assert "created  demo.admin" in out
    assert PASSWORD not in out


def test_running_twice_keeps_existing_accounts_and_reports_them(
    database_url: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert _seed(monkeypatch) == 0
    first = {name: (u.id, u.password_hash) for name, u in _users(database_url).items()}
    capsys.readouterr()

    assert _seed(monkeypatch, "a different password") == 0

    again = {name: (u.id, u.password_hash) for name, u in _users(database_url).items()}
    assert again == first
    out = capsys.readouterr().out
    assert "created" not in out
    assert out.count("already exists; left unchanged") == len(DEMO_ACCOUNTS)


def test_refuses_production_before_asking_for_a_password(
    database_url: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("APP_ENVIRONMENT", "production")
    _no_prompt(monkeypatch)

    assert manage.main(["seed-demo"]) == 2

    assert "production" in capsys.readouterr().err
    assert _users(database_url) == {}


def test_requires_the_database_at_the_latest_migration(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    url = f"sqlite:///{(tmp_path / 'unmigrated.db').as_posix()}"
    engine = create_engine(url)
    Base.metadata.create_all(engine)
    engine.dispose()
    monkeypatch.setenv("APP_DATABASE_URL", url)
    monkeypatch.delenv("APP_ENVIRONMENT", raising=False)
    _no_prompt(monkeypatch)

    assert manage.main(["seed-demo"]) == 2

    err = capsys.readouterr().err
    assert "current: none" in err
    assert "alembic upgrade head" in err
    assert _users(url) == {}


def test_rejects_a_short_password(
    database_url: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert _seed(monkeypatch, "short") == 2

    assert "at least" in capsys.readouterr().err
    assert _users(database_url) == {}


def _settings(url: str) -> PlatformSettings:
    return PlatformSettings(_env_file=None, database_url=url, environment="test")


def test_seeders_run_after_the_accounts_in_the_same_transaction(
    database_url: str, capsys: pytest.CaptureFixture[str]
) -> None:
    seen: list[DemoContext] = []

    def seeder(context: DemoContext) -> str:
        seen.append(context)
        admin = context.by_role(Role.ADMIN)[0]
        if context.session.get(AppState, SEED_KEY) is None:
            context.session.add(
                AppState(key=SEED_KEY, value=admin.username, updated_at=context.now)
            )
            return "added 1"
        return "added 0"

    seeds = (DemoSeed("sample", seeder),)
    assert manage.seed_demo_data(_settings(database_url), PASSWORD, seeds) == 0
    assert manage.seed_demo_data(_settings(database_url), PASSWORD, seeds) == 0

    [first, second] = seen
    assert {u.username for u in first.accounts} == {a.username for a in DEMO_ACCOUNTS}
    assert "demo.former" not in {u.username for u in first.by_role(Role.USER)}
    assert "demo.former" in {u.username for u in first.by_role(Role.USER, active_only=False)}
    assert first.now.tzinfo is not None
    out = capsys.readouterr().out
    assert "sample: added 1" in out
    assert "sample: added 0" in out
    engine = create_engine(database_url)
    try:
        with Session(engine) as session:
            assert session.get(AppState, SEED_KEY) is not None
    finally:
        engine.dispose()


def test_a_failing_seeder_saves_nothing(
    database_url: str, capsys: pytest.CaptureFixture[str]
) -> None:
    def broken(context: DemoContext) -> str:
        context.session.add(AppState(key=SEED_KEY, value="x", updated_at=context.now))
        raise ValueError("bad sample")

    seeds = (DemoSeed("broken", broken),)
    assert manage.seed_demo_data(_settings(database_url), PASSWORD, seeds) == 1

    assert "'broken' failed, so nothing was saved: ValueError: bad sample" in (
        capsys.readouterr().err
    )
    assert _users(database_url) == {}


def _register_seeder(registrar: Registrar, _settings: object) -> None:
    registrar.add_demo_seeder("from-module", lambda context: "nothing to add")


SEEDING_MODULE = ModuleSpec(name="seeding", register=_register_seeder)


@pytest.mark.parametrize("enabled", [True, False])
def test_only_enabled_modules_register_seeders(make_client: ClientFactory, enabled: bool) -> None:
    client = make_client(catalog=(SEEDING_MODULE,), modules=["seeding"] if enabled else [])
    app: Any = client.app

    assert ("from-module" in [seed.name for seed in app.state.demo_seeds]) is enabled
