"""Operator commands, run from `backend/` after `uv run alembic upgrade head`.

uv run python -m app.manage create-superadmin --username admin
echo $PASSWORD | uv run python -m app.manage create-superadmin --username admin --password-stdin
uv run python -m app.manage create-superadmin --username admin --if-no-users
uv run python -m app.manage unlock --username admin
uv run python -m app.manage backup
uv run python -m app.manage restore --name app-auto-20260101-020000.db   (app stopped)
"""

import argparse
import getpass
import sys
from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.platform.auth.constants import CliMessages
from app.platform.auth.models import Role, User
from app.platform.auth.passwords import hash_password
from app.platform.auth.repository import AuthRepository
from app.platform.auth.service import normalize_username
from app.platform.database import Database
from app.platform.ops.backup import BackupService, BackupUnavailableError, InvalidBackupError
from app.platform.ops.constants import BackupCli
from app.platform.settings import PlatformSettings


def create_superadmin(
    settings: PlatformSettings, username: str, display_name: str, password: str
) -> int:
    username = normalize_username(username)
    min_length = settings.auth.password_min_length
    if not 1 <= len(username) <= 150:
        sys.stderr.write(CliMessages.INVALID_USERNAME)
        return 2
    if len(password) < min_length:
        sys.stderr.write(CliMessages.TOO_SHORT.format(min_length=min_length))
        return 2
    database = Database(settings.database_url)
    try:
        with database.session_factory() as session:
            session.add(
                User(
                    username=username,
                    display_name=display_name or username,
                    password_hash=hash_password(password),
                    role=Role.SUPER_ADMIN.value,
                )
            )
            session.commit()
    except IntegrityError:
        sys.stderr.write(CliMessages.EXISTS.format(username=username))
        return 1
    finally:
        database.dispose()
    sys.stdout.write(CliMessages.CREATED.format(username=username))
    return 0


def has_users(settings: PlatformSettings) -> bool:
    database = Database(settings.database_url)
    try:
        with database.session_factory() as session:
            return session.scalar(select(User.id).limit(1)) is not None
    finally:
        database.dispose()


def _read_password(from_stdin: bool) -> str | None:
    if from_stdin:
        return sys.stdin.readline().rstrip("\r\n")
    password = getpass.getpass(CliMessages.PASSWORD_PROMPT)
    if password != getpass.getpass(CliMessages.CONFIRM_PROMPT):
        sys.stderr.write(CliMessages.MISMATCH)
        return None
    return password


def unlock(settings: PlatformSettings, username: str) -> int:
    """Emergency recovery when every administrator is locked out: clears all locks on a name."""
    username = normalize_username(username)
    database = Database(settings.database_url)
    try:
        with database.session_factory() as session:
            repo = AuthRepository(session)
            user = repo.user_by_username(username)
            if user is not None:
                repo.unlock_user(user.id, username)
            else:
                repo.clear_throttles(username)
            repo.commit()
    finally:
        database.dispose()
    sys.stdout.write(CliMessages.UNLOCKED.format(username=username))
    return 0


def backup(settings: PlatformSettings) -> int:
    service = BackupService.from_settings(settings)
    try:
        info = service.create("manual")
    except BackupUnavailableError:
        sys.stderr.write(BackupCli.UNAVAILABLE)
        return 2
    sys.stdout.write(BackupCli.CREATED.format(path=service.find(info.name)))
    return 0


def restore(settings: PlatformSettings, name: str, confirmed: bool) -> int:
    """Replace the SQLite database with a backup. The app must be stopped first."""
    service = BackupService.from_settings(settings)
    if not service.available:
        sys.stderr.write(BackupCli.UNAVAILABLE)
        return 2
    try:
        path = service.find(name)
    except FileNotFoundError:
        sys.stderr.write(BackupCli.NOT_FOUND.format(name=name, directory=service.directory))
        return 2
    if not confirmed:
        answer = input(BackupCli.CONFIRM.format(name=name))
        if answer.strip() != "RESTORE":
            sys.stdout.write(BackupCli.CANCELLED)
            return 1
    try:
        safety = service.restore(path)
    except InvalidBackupError:
        sys.stderr.write(BackupCli.NOT_A_BACKUP.format(path=path))
        return 2
    sys.stdout.write(BackupCli.RESTORED.format(name=name, safety=safety.name))
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.manage")
    commands = parser.add_subparsers(dest="command", required=True)
    create = commands.add_parser("create-superadmin", help="Create the first SUPER_ADMIN")
    create.add_argument("--username", required=True)
    create.add_argument("--display-name", default="")
    create.add_argument("--password-stdin", action="store_true")
    create.add_argument(
        "--if-no-users",
        action="store_true",
        help="Do nothing, successfully, when any account already exists (for setup scripts)",
    )
    unlock_parser = commands.add_parser(
        "unlock", help="Clear every sign-in lock on a username (emergency recovery)"
    )
    unlock_parser.add_argument("--username", required=True)
    commands.add_parser("backup", help="Back up the SQLite database now")
    restore_parser = commands.add_parser(
        "restore", help="Replace the SQLite database with a backup (stop the app first)"
    )
    restore_parser.add_argument("--name", required=True, help="A file name from the backups folder")
    restore_parser.add_argument("--yes", action="store_true", help="Do not ask for confirmation")
    args = parser.parse_args(argv)

    settings = PlatformSettings()
    if args.command == "unlock":
        return unlock(settings, args.username)
    if args.command == "backup":
        return backup(settings)
    if args.command == "restore":
        return restore(settings, args.name, args.yes)
    if args.if_no_users and has_users(settings):
        sys.stdout.write(CliMessages.USERS_EXIST)
        return 0
    password = _read_password(args.password_stdin)
    if password is None:
        return 2
    return create_superadmin(settings, args.username, args.display_name, password)


if __name__ == "__main__":
    raise SystemExit(main())
