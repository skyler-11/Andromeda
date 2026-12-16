"""SQLite backups: on request, on a schedule with retention, and restore from the command line."""

import sqlite3
from collections.abc import Callable
from contextlib import closing
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import manage
from app.platform.auth.models import Role
from app.platform.ops.backup import BackupBusyError, BackupService, InvalidBackupError
from tests.helpers import add_user, csrf, error_code, https_client, login
from tests.postgres import sqlite_only

ClientFactory = Callable[..., TestClient]
BACKUPS = "/api/v1/admin/backups"


class StepClock:
    def __init__(self) -> None:
        self.now = datetime(2030, 1, 1, 2, 0, tzinfo=UTC)

    def __call__(self) -> datetime:
        return self.now


def _database(path: Path, rows: list[str]) -> Path:
    with closing(sqlite3.connect(path)) as connection:
        connection.execute("CREATE TABLE alembic_version (version_num TEXT)")
        connection.execute("CREATE TABLE notes (body TEXT)")
        connection.execute("CREATE TABLE auth_sessions (id TEXT, revoked_at TIMESTAMP)")
        connection.execute("CREATE TABLE auth_password_links (id INTEGER, used_at TIMESTAMP)")
        connection.executemany("INSERT INTO notes VALUES (?)", [(row,) for row in rows])
        connection.commit()
    return path


def _notes(path: Path) -> list[str]:
    with closing(sqlite3.connect(path)) as connection:
        return [row[0] for row in connection.execute("SELECT body FROM notes ORDER BY body")]


@sqlite_only
def test_superadmins_back_up_on_request(make_client: ClientFactory) -> None:
    client = make_client(backup_enabled=True)
    add_user(client, "root", Role.SUPER_ADMIN)
    root = https_client(client.app)
    login(root, "root")

    created = root.post(BACKUPS, headers=csrf(root))
    listed = root.get(BACKUPS).json()["data"]

    assert created.status_code == 201
    assert created.json()["data"]["kind"] == "manual"
    assert listed["available"] is True
    assert (listed["intervalHours"], listed["keep"]) == (24, 14)
    assert created.json()["data"]["name"] in [item["name"] for item in listed["items"]]


def test_backups_are_unavailable_without_a_sqlite_file(make_client: ClientFactory) -> None:
    client = make_client(backup_enabled=False)
    add_user(client, "root", Role.SUPER_ADMIN)
    root = https_client(client.app)
    login(root, "root")

    assert error_code(root.post(BACKUPS, headers=csrf(root))) == "BACKUP_UNAVAILABLE"
    assert root.get(BACKUPS).json()["data"]["available"] is False


def test_scheduled_backups_run_once_per_interval_and_keep_the_newest(tmp_path: Path) -> None:
    source = _database(tmp_path / "app.db", ["a"])
    folder = tmp_path / "backups"
    folder.mkdir()
    deploy_copy = folder / "app-20291231-235959.db"
    deploy_copy.write_bytes(source.read_bytes())
    # Another app sharing the folder: never listed or pruned.
    other_app = folder / "crm-auto-20200101-000000.db"
    other_app.write_bytes(source.read_bytes())
    clock = StepClock()
    service = BackupService(source, folder, keep=2, interval_hours=24, clock=clock)

    made = []
    for _ in range(4):
        made.append(service.backup_if_due())
        clock.now += timedelta(hours=12)

    assert [b is not None for b in made] == [True, False, True, False]
    clock.now += timedelta(hours=24)
    service.backup_if_due()
    kinds = [b.kind for b in service.list()]
    # Two automatic backups kept; the deploy script's copy is never pruned.
    assert sorted(kinds) == ["auto", "auto", "deploy"]
    assert deploy_copy.exists()
    assert other_app.exists()
    with pytest.raises(FileNotFoundError):
        service.find(other_app.name)


def test_a_backup_of_a_wal_database_is_one_self_contained_file(tmp_path: Path) -> None:
    source = _database(tmp_path / "app.db", ["a"])
    with closing(sqlite3.connect(source)) as connection:
        connection.execute("PRAGMA journal_mode = WAL")
    folder = tmp_path / "backups"

    made = BackupService(source, folder, keep=2, interval_hours=24).create()

    assert [path.name for path in folder.iterdir()] == [made.name]
    with closing(sqlite3.connect(folder / made.name)) as copy:
        assert copy.execute("PRAGMA journal_mode").fetchone() == ("delete",)
    assert _notes(folder / made.name) == ["a"]


def test_a_second_backup_on_request_is_refused_while_one_runs(tmp_path: Path) -> None:
    service = BackupService(_database(tmp_path / "app.db", []), tmp_path / "b", 14, 24)
    service._lock.acquire()
    try:
        with pytest.raises(BackupBusyError):
            service.create("manual", wait=False)
    finally:
        service._lock.release()
    assert service.create("manual", wait=False).kind == "manual"


def test_restore_replaces_the_database_and_keeps_the_previous_one(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    source = _database(tmp_path / "app.db", ["before"])
    with closing(sqlite3.connect(source)) as connection:
        connection.execute("INSERT INTO auth_sessions VALUES ('stolen', NULL)")
        connection.execute("INSERT INTO auth_password_links VALUES (1, NULL), (2, '2029-01-01')")
        connection.commit()
    service = BackupService(source, tmp_path / "backups", keep=14, interval_hours=24)
    saved = service.create("manual")
    with closing(sqlite3.connect(source)) as connection:
        connection.execute("INSERT INTO notes VALUES ('after')")
        connection.commit()
    monkeypatch.setenv("APP_DATABASE_URL", f"sqlite:///{source.as_posix()}")
    monkeypatch.setenv("APP_BACKUP_ENABLED", "true")
    monkeypatch.setattr("builtins.input", lambda _: "no")

    assert manage.main(["restore", "--name", saved.name]) == 1
    assert _notes(source) == ["after", "before"]
    assert manage.main(["restore", "--name", "../app.db", "--yes"]) == 2

    assert manage.main(["restore", "--name", saved.name, "--yes"]) == 0

    assert _notes(source) == ["before"]
    safety = next(b for b in service.list() if b.kind == "pre-restore")
    assert _notes(tmp_path / "backups" / safety.name) == ["after", "before"]
    # A backup can predate a revocation, so restored sessions and unused links are cancelled.
    with closing(sqlite3.connect(source)) as connection:
        revoked = connection.execute("SELECT revoked_at FROM auth_sessions").fetchall()
        links = connection.execute("SELECT id FROM auth_password_links").fetchall()
    assert revoked[0][0] is not None
    assert links == [(2,)]


def test_restore_refuses_a_file_that_is_not_an_app_database(tmp_path: Path) -> None:
    source = _database(tmp_path / "app.db", ["kept"])
    service = BackupService(source, tmp_path / "backups", keep=14, interval_hours=24)
    (tmp_path / "backups").mkdir()
    bogus = tmp_path / "backups" / "other.db"
    with closing(sqlite3.connect(bogus)) as connection:
        connection.execute("CREATE TABLE t (x)")
        connection.commit()

    with pytest.raises(InvalidBackupError):
        service.restore(bogus)
    assert _notes(source) == ["kept"]


def test_disabled_backups_start_no_job(make_client: ClientFactory) -> None:
    client = make_client(backup_enabled=False)
    app: Any = client.app

    assert "database_backup" not in [job.name for job in app.state.ops.jobs.snapshot()]
