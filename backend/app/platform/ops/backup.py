"""SQLite backups through SQLite's online backup API, which copies safely while the app runs.

Other databases (Oracle) are backed up with their own procedure; the app does not attempt it.
File names, for a database file `app.db`: `app-auto-<stamp>.db` (scheduled), `app-manual-<stamp>.db`
(on request) and `app-pre-restore-<stamp>.db` (taken before a restore). Copies made by the deploy
scripts before migrations (`app-<stamp>.db`) are listed as `deploy` and never deleted. Files named
after other databases are ignored, so apps sharing a backup folder never touch each other's.
"""

import os
import re
import sqlite3
import threading
import time
import uuid
from collections.abc import Callable
from contextlib import closing
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Literal

from sqlalchemy import make_url

from app.platform.database import utcnow
from app.platform.logging import get_logger
from app.platform.ops.constants import OpsLogEvents
from app.platform.settings import PlatformSettings

BackupKind = Literal["auto", "manual", "pre-restore", "deploy"]
_STAMP = "%Y%m%d-%H%M%S"
_KINDS: dict[str, BackupKind] = {"auto": "auto", "manual": "manual", "pre-restore": "pre-restore"}
PARTIAL_SUFFIX = ".partial"
# Partial files older than this were left by a process that stopped mid-backup.
STALE_PARTIAL_SECONDS = 3600


class BackupUnavailableError(RuntimeError):
    """The database is not a SQLite file, or backups are switched off."""


class BackupBusyError(RuntimeError):
    """Another backup is running in this process."""


class InvalidBackupError(ValueError):
    """The file is not a readable database backup of this app."""


@dataclass(frozen=True)
class BackupInfo:
    name: str
    kind: BackupKind
    created_at: datetime
    size_bytes: int


def sqlite_file(database_url: str) -> Path | None:
    url = make_url(database_url)
    if url.get_backend_name() != "sqlite" or url.database in (None, "", ":memory:"):
        return None
    return Path(str(url.database))


class BackupService:
    def __init__(
        self,
        source: Path | None,
        directory: Path | None,
        keep: int,
        interval_hours: int,
        clock: Callable[[], datetime] = utcnow,
    ) -> None:
        self.source = source
        self.directory = directory
        self.keep = keep
        self.interval = timedelta(hours=interval_hours)
        self._clock = clock
        # One backup or prune at a time in this process.
        self._lock = threading.Lock()
        stem = re.escape(source.stem) if source is not None else "(?!)"
        self._ours = re.compile(
            rf"^{stem}-(?P<kind>auto|manual|pre-restore)-(?P<stamp>\d{{8}}-\d{{6}})(-\d+)?\.db$"
        )
        self._deploy = re.compile(rf"^{stem}-\d{{8}}-\d{{6}}\.db$")

    @classmethod
    def from_settings(
        cls, settings: PlatformSettings, clock: Callable[[], datetime] = utcnow
    ) -> "BackupService":
        source = sqlite_file(settings.database_url) if settings.backup_enabled else None
        directory = settings.backup_dir
        if directory is None and source is not None:
            directory = source.parent / "backups"
        return cls(source, directory, settings.backup_keep, settings.backup_interval_hours, clock)

    @property
    def available(self) -> bool:
        return self.source is not None and self.directory is not None

    def _paths(self) -> tuple[Path, Path]:
        # sqlite3.connect would silently create an empty database where none exists yet.
        if self.source is None or self.directory is None or not self.source.is_file():
            raise BackupUnavailableError
        return self.source, self.directory

    def create(self, kind: BackupKind = "manual", *, wait: bool = True) -> BackupInfo:
        """Copy the database. With `wait=False`, raise BackupBusyError instead of queueing."""
        source, directory = self._paths()
        if not self._lock.acquire(blocking=wait):
            raise BackupBusyError
        try:
            directory.mkdir(parents=True, exist_ok=True)
            self._remove_stale_partials(directory)
            target = self._reserve_name(source, directory, kind)
            # Unique, so another process backing up at the same moment cannot share it.
            partial = directory / f"{target.stem}.{uuid.uuid4().hex}{PARTIAL_SUFFIX}"
            try:
                with (
                    closing(sqlite3.connect(source)) as src,
                    closing(sqlite3.connect(partial)) as dst,
                ):
                    src.backup(dst)
                    # The copy inherits WAL mode, which would add -wal/-shm files beside it.
                    dst.execute("PRAGMA journal_mode = DELETE")
                _check(partial)
                os.replace(partial, target)
            except BaseException:
                target.unlink(missing_ok=True)
                raise
            finally:
                partial.unlink(missing_ok=True)
            self._prune(directory, kind)
        finally:
            self._lock.release()
        get_logger().info(OpsLogEvents.BACKUP_CREATED, name=target.name, kind=kind)
        info = self._info(target)
        if info is None:
            raise FileNotFoundError(target)
        return info

    def backup_if_due(self) -> BackupInfo | None:
        """The scheduled backup: only when the newest automatic one is older than the interval."""
        if not self.available or self.source is None or not self.source.is_file():
            return None
        latest = next((b for b in self.list() if b.kind == "auto"), None)
        if latest is not None and self._clock() - latest.created_at < self.interval:
            return None
        return self.create("auto")

    def list(self) -> list[BackupInfo]:
        """This database's backups, newest first."""
        if self.directory is None or not self.directory.is_dir():
            return []
        found = (self._info(path) for path in self.directory.glob("*.db"))
        backups = [info for info in found if info is not None]
        return sorted(backups, key=lambda b: (b.created_at, b.name), reverse=True)

    def find(self, name: str) -> Path:
        if self.directory is None:
            raise BackupUnavailableError
        # Names only (a path could point outside the folder), and only this database's backups.
        if Path(name).name != name or ":" in name:
            raise FileNotFoundError(name)
        path = self.directory / name
        if self._info(path) is None:
            raise FileNotFoundError(name)
        return path

    def restore(self, backup: Path) -> BackupInfo:
        """Replace the database with `backup`. Only while the app is stopped (see manage.py).

        Sessions and unused set-password links in the restored copy are cancelled: the backup may
        predate a revocation, such as a password change after a compromise.
        """
        source, _ = self._paths()
        _check(backup, require_app_tables=True)
        safety = self.create("pre-restore")
        with closing(sqlite3.connect(backup)) as src, closing(sqlite3.connect(source)) as dst:
            src.backup(dst)
        _cancel_sign_ins(source, self._clock())
        return safety

    def _reserve_name(self, source: Path, directory: Path, kind: BackupKind) -> Path:
        base = f"{source.stem}-{kind}-{self._clock().strftime(_STAMP)}"
        counter = 1
        while True:
            target = directory / (f"{base}.db" if counter == 1 else f"{base}-{counter}.db")
            try:
                # Exclusive create, so two processes cannot pick the same name.
                with open(target, "x"):
                    return target
            except FileExistsError:
                counter += 1

    def _prune(self, directory: Path, kind: BackupKind) -> None:
        if kind not in ("auto", "manual"):
            return
        same_kind = [b for b in self.list() if b.kind == kind]
        for old in same_kind[self.keep :]:
            (directory / old.name).unlink(missing_ok=True)
            get_logger().info(OpsLogEvents.BACKUP_PRUNED, name=old.name)

    def _remove_stale_partials(self, directory: Path) -> None:
        cutoff = time.time() - STALE_PARTIAL_SECONDS
        for path in directory.glob(f"*{PARTIAL_SUFFIX}"):
            try:
                if path.stat().st_mtime < cutoff:
                    path.unlink()
            except OSError:
                continue

    def _info(self, path: Path) -> BackupInfo | None:
        """None for files that are not this database's backups or that vanished meanwhile."""
        match = self._ours.match(path.name)
        if match is None and not self._deploy.match(path.name):
            return None
        try:
            stat = path.stat()
        except FileNotFoundError:
            return None
        if match is None:
            # Deploy-script copies are named in local time, so their file time is used instead.
            return BackupInfo(
                path.name, "deploy", datetime.fromtimestamp(stat.st_mtime, UTC), stat.st_size
            )
        created = datetime.strptime(match["stamp"], _STAMP).replace(tzinfo=UTC)
        return BackupInfo(path.name, _KINDS[match["kind"]], created, stat.st_size)


def _check(path: Path, *, require_app_tables: bool = False) -> None:
    """A usable copy passes SQLite's quick check; a restore source must also be this app's."""
    try:
        uri = f"{path.resolve().as_uri()}?mode=ro"
        with closing(sqlite3.connect(uri, uri=True)) as connection:
            result = connection.execute("PRAGMA quick_check").fetchone()
            tables = connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='alembic_version'"
            ).fetchall()
    except sqlite3.DatabaseError as exc:
        raise InvalidBackupError(path.name) from exc
    if result is None or result[0] != "ok" or (require_app_tables and not tables):
        raise InvalidBackupError(path.name)


def _cancel_sign_ins(database: Path, now: datetime) -> None:
    """Everyone signs in again, and emailed links sent before the backup stop working."""
    # Stored like UtcDateTime does: naive UTC. Older backups may lack the links table.
    stamp = now.astimezone(UTC).replace(tzinfo=None).isoformat(" ")
    with closing(sqlite3.connect(database)) as connection:
        tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master")}
        if "auth_sessions" in tables:
            connection.execute(
                "UPDATE auth_sessions SET revoked_at = ? WHERE revoked_at IS NULL", (stamp,)
            )
        if "auth_password_links" in tables:
            connection.execute("DELETE FROM auth_password_links WHERE used_at IS NULL")
        connection.commit()
