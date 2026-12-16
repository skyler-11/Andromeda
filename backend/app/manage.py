"""Operator commands, run from `backend/` after `uv run alembic upgrade head`.

uv run python -m app.manage create-superadmin --username admin
echo $PASSWORD | uv run python -m app.manage create-superadmin --username admin --password-stdin
uv run python -m app.manage create-superadmin --username admin --if-no-users
uv run python -m app.manage unlock --username admin
uv run python -m app.manage backup
uv run python -m app.manage restore --name app-auto-20260101-020000.db   (app stopped)
uv run python -m app.manage seed-demo   (development/test only; prompts for the demo password)
"""

import argparse
import getpass
import sys
from collections.abc import Sequence
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.main import create_app
from app.platform.auth.constants import CliMessages
from app.platform.auth.models import Role, User
from app.platform.auth.passwords import hash_password
from app.platform.auth.repository import AuthRepository
from app.platform.auth.service import normalize_username
from app.platform.constants import DemoText
from app.platform.database import Database, utcnow
from app.platform.demo import DemoReport, DemoSeed, DemoSeedError, get_demo_seeds, seed_demo
from app.platform.ops.backup import BackupService, BackupUnavailableError, InvalidBackupError
from app.platform.ops.constants import BackupCli
from app.platform.settings import PlatformSettings

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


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
    database = Database(settings.database_url, settings.db)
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
    database = Database(settings.database_url, settings.db)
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
    database = Database(settings.database_url, settings.db)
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


def _migration_heads(settings: PlatformSettings) -> tuple[set[str], set[str]]:
    """The database's current Alembic revisions and the latest ones in the code."""
    latest = set(ScriptDirectory(str(MIGRATIONS_DIR)).get_heads())
    database = Database(settings.database_url, settings.db)
    try:
        with database.engine.connect() as connection:
            current = set(MigrationContext.configure(connection).get_current_heads())
    finally:
        database.dispose()
    return current, latest


def _quiet(settings: PlatformSettings) -> PlatformSettings:
    # The app is built only to collect registered seeders; keep its startup warnings (such as the
    # development-only temporary sign-in key) off the report.
    return settings.model_copy(update={"log_level": "ERROR", "log_dir": None})


def _report_demo(report: DemoReport, seeds: Sequence[DemoSeed]) -> None:
    out = sys.stdout.write
    out(DemoText.HEADER_ACCOUNTS)
    for account in report.created:
        state = DemoText.STATE_ACTIVE
        if not account.is_active:
            state = DemoText.STATE_INACTIVE
        elif account.must_change_password:
            state = DemoText.STATE_MUST_CHANGE
        out(DemoText.CREATED.format(username=account.username, role=account.role, state=state))
    for username in report.existing:
        out(DemoText.EXISTING.format(username=username))
    out(DemoText.HEADER_DATA)
    if not seeds:
        out(DemoText.NO_SEEDERS)
    for name, summary in report.seeded:
        out(DemoText.SEEDED.format(name=name, summary=summary))
    out(DemoText.DONE)


def seed_demo_data(
    settings: PlatformSettings, password: str, seeds: Sequence[DemoSeed] | None = None
) -> int:
    """Create the demo accounts and every registered seeder's sample data, in one transaction."""
    if seeds is None:
        seeds = get_demo_seeds(create_app(_quiet(settings)))
    database = Database(settings.database_url, settings.db)
    try:
        with database.session_factory() as session:
            report = seed_demo(session, password, seeds, utcnow())
            session.commit()
    except DemoSeedError as exc:
        sys.stderr.write(DemoText.FAILED.format(name=exc.name, error=exc))
        return 1
    except IntegrityError:
        sys.stderr.write(DemoText.CONFLICT)
        return 1
    finally:
        database.dispose()
    _report_demo(report, seeds)
    return 0


def seed_demo_command(settings: PlatformSettings, from_stdin: bool) -> int:
    if settings.environment == "production":
        sys.stderr.write(DemoText.PRODUCTION)
        return 2
    current, latest = _migration_heads(settings)
    if current != latest:
        sys.stderr.write(
            DemoText.NOT_AT_HEAD.format(
                current=", ".join(sorted(current)) or DemoText.NO_REVISION,
                latest=", ".join(sorted(latest)),
            )
        )
        return 2
    password = _read_password(from_stdin)
    if password is None:
        return 2
    min_length = settings.auth.password_min_length
    if len(password) < min_length:
        sys.stderr.write(CliMessages.TOO_SHORT.format(min_length=min_length))
        return 2
    return seed_demo_data(settings, password)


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
    seed_parser = commands.add_parser(
        "seed-demo",
        help="Add made-up demo accounts and sample data (refused in production; safe to rerun)",
    )
    seed_parser.add_argument(
        "--password-stdin", action="store_true", help="Read the shared demo password from stdin"
    )
    args = parser.parse_args(argv)

    settings = PlatformSettings()
    if args.command == "seed-demo":
        return seed_demo_command(settings, args.password_stdin)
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
