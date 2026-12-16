"""Deploy-time checks for setup.bat and service.bat. Run from the app folder with .venv python.

Reads the same settings as the app (.env, then secrets/app.env), so the scripts never parse
database URLs or guess what the app will do. Never prints passwords.

    check                 build the app once. Exit 0 ok, 42 configuration refused (fix .env
                          or secrets; rebuilding .venv will not help), 43 a dependency failed
                          to import (rebuilding .venv is appropriate).
    database              print JSON: sqlite_path, password_missing and migration state
                          (new, pending, current or unknown).
    url-with-password     print APP_DATABASE_URL including the password given in the
                          DEPLOY_DB_PASSWORD environment variable (Unicode-safe, unlike a
                          Windows PowerShell pipe, and never on a command line).
"""

# ruff: noqa: T201 - a command-line helper: printing is its interface to deploy.ps1.

import json
import os
import sys
import traceback

CONFIG_REFUSED = 42
BROKEN_ENVIRONMENT = 43


def _describe(exc: Exception) -> str:
    """Error text without the raw settings input, which may contain database passwords."""
    from pydantic import ValidationError

    if not isinstance(exc, ValidationError):
        return str(exc)
    problems = []
    for error in exc.errors(include_input=False, include_url=False):
        where = ".".join(str(part) for part in error["loc"]) or "settings"
        problems.append(f"{where}: {error['msg'].removeprefix('Value error, ')}")
    return "\n  ".join(problems)


def _check() -> int:
    try:
        from app.main import create_app
    except ImportError:
        traceback.print_exc()
        print("\nA dependency failed to import: the virtual environment is incomplete.")
        return BROKEN_ENVIRONMENT
    try:
        app = create_app()
    except ImportError:
        traceback.print_exc()
        print("\nA dependency failed to import: the virtual environment is incomplete.")
        return BROKEN_ENVIRONMENT
    except Exception as exc:  # noqa: BLE001 - every other failure here is a configuration refusal
        print(f"CONFIGURATION REFUSED (the virtual environment is fine):\n\n  {_describe(exc)}\n")
        print("Fix .env or secrets\\app.env, then re-run.")
        return CONFIG_REFUSED
    if app.state.settings.static_dir is None:
        print("WARNING: APP_STATIC_DIR is unset, so IIS will not show the web UI.")
        print("         Set APP_STATIC_DIR=static in .env.")
    from app.platform.logging import log_file_path

    log_file = log_file_path(app.state.settings)
    if log_file is None:
        print("WARNING: APP_LOG_DIR is blank, so nothing is logged to a file and")
        print("         System Health > Logs stays empty. Set APP_LOG_DIR=logs in .env.")
    else:
        print(f"Log file: {log_file.resolve()}")
    return 0


def _database() -> int:
    from pathlib import Path

    from sqlalchemy import create_engine
    from sqlalchemy.engine import make_url

    from app.platform.settings import PlatformSettings

    url = make_url(PlatformSettings().database_url)
    result: dict[str, object] = {"sqlite_path": None, "password_missing": False}
    if url.get_backend_name() == "sqlite":
        database = url.database or ""
        if database and database != ":memory:":
            path = Path(database).resolve()
            result["sqlite_path"] = str(path)
            if not path.is_file():
                result["state"] = "new"
                print(json.dumps(result))
                return 0
    elif url.username and url.password is None:
        result["password_missing"] = True
        result["state"] = "unknown"
        print(json.dumps(result))
        return 0

    from alembic.config import Config
    from alembic.runtime.migration import MigrationContext
    from alembic.script import ScriptDirectory

    engine = create_engine(url)
    try:
        with engine.connect() as connection:
            current = set(MigrationContext.configure(connection).get_current_heads())
    finally:
        engine.dispose()
    heads = set(ScriptDirectory.from_config(Config("alembic.ini")).get_heads())
    result["state"] = "current" if current == heads else ("new" if not current else "pending")
    print(json.dumps(result))
    return 0


def _url_with_password() -> int:
    from sqlalchemy.engine import make_url

    from app.platform.settings import PlatformSettings

    password = os.environ.get("DEPLOY_DB_PASSWORD", "")
    if not password:
        print("No password was entered.", file=sys.stderr)
        return 1
    url = make_url(PlatformSettings().database_url).set(password=password)
    print(url.render_as_string(hide_password=False))
    return 0


def main(argv: list[str]) -> int:
    commands = {"check": _check, "database": _database, "url-with-password": _url_with_password}
    if len(argv) != 1 or argv[0] not in commands:
        print(__doc__, file=sys.stderr)
        return 2
    if argv[0] != "check":
        try:
            return commands[argv[0]]()
        except Exception as exc:  # noqa: BLE001 - report briefly; SQLAlchemy hides passwords
            first_line = str(exc).splitlines()[0] if str(exc) else ""
            print(f"{type(exc).__name__}: {first_line}", file=sys.stderr)
            return 1
    return commands[argv[0]]()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
