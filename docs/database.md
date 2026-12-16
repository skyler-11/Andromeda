# Databases

Andromeda talks to its database through synchronous SQLAlchemy, one session per request. One
setting, `APP_DATABASE_URL`, chooses the database when the process starts. Connection behavior is
tuned with `APP_DB_*` settings (see `backend/.env.example`).

## Choosing a database

| | SQLite (default) | PostgreSQL | Oracle |
| --- | --- | --- | --- |
| URL | `sqlite:///./data/app.db` | `postgresql+psycopg://user@host:5432/appdb` | `oracle+oracledb://user@host:1521/?service_name=APPDB` |
| Driver | Built into Python | `uv sync --extra postgres` | `uv sync --extra oracle` |
| Server | None: one file, portable | A PostgreSQL server | Usually a DBA-managed server |
| Suits | One app server; mostly reading; up to a few hundred users | Many workers or servers; heavy concurrent writing | Company standard or shared official data |
| Backups | Built in (System Health and `app.manage backup`) | Your own (`pg_dump`, server backups) | DBA procedure |
| Verified | Whole test suite | Whole test suite and migrations on PostgreSQL 16 | Offline SQL generation only; not yet against a real server |

The Windows bundle includes both optional drivers, so a server can switch databases by changing
`APP_DATABASE_URL`. Put the URL without the password in `.env`; the setup scripts ask for the
password and keep the full URL in `secrets\app.env`.

## SQLite behavior

- Foreign keys are checked on every connection, as Oracle and PostgreSQL always do. Migrations
  switch the check off for their own connection, because SQLite batch migrations copy and drop
  tables.
- Database files use write-ahead logging (WAL): readers do not wait for a writer. While the app
  runs, the file has `-wal` and `-shm` companions; copy all three if you copy the database by
  hand. The app's backups and the deploy script's pre-migration copy already handle this.
- A write that finds another write in progress waits `APP_DB_SQLITE_BUSY_TIMEOUT_MS` (5 seconds),
  then the request gets 503 `DATABASE_UNAVAILABLE`.

## Connection pool

The defaults are DIANA's production values:

| Setting | Default | Meaning |
| --- | --- | --- |
| `APP_DB_POOL_SIZE` | 10 | Connections kept open |
| `APP_DB_MAX_OVERFLOW` | 0 | Extra connections opened briefly under load |
| `APP_DB_POOL_TIMEOUT_SECONDS` | 30 | How long a request waits for a free connection |
| `APP_DB_POOL_RECYCLE_SECONDS` | 1800 | Replace connections older than this, before a firewall drops them (0 = never) |

Every connection is checked before use, so one dropped overnight is replaced rather than failing
a request. Synchronous routes run on up to 40 worker threads. When more requests need the
database than the pool has connections, the rest wait. A request that still has no connection
after the timeout gets 503 `DATABASE_UNAVAILABLE` with `Retry-After: 5`. The same answer is given
when the database cannot be reached. Coding errors, such as a missing table, remain 500s.

Each server process has its own pool. Check that processes × (pool size + overflow) stays below
what the database allows: PostgreSQL's `max_connections` (100 by default), or the Oracle
account's session limit.

## PostgreSQL

1. Create a database and an account that owns it.
2. `uv sync --extra postgres`, set `APP_DATABASE_URL=postgresql+psycopg://...`, then
   `uv run alembic upgrade head`.

To run the backend tests on PostgreSQL, give an account that may create databases:

```powershell
$env:ANDROMEDA_TEST_POSTGRES_URL = 'postgresql+psycopg://postgres@127.0.0.1:5432/postgres'
uv run pytest
```

Each app under test gets its own empty database, dropped afterwards. Tests of SQLite-only
behavior, such as file backups, are skipped. A local server can come from the PostgreSQL
installer, Docker (`docker run -e POSTGRES_HOST_AUTH_METHOD=trust -p 5432:5432 postgres:16`), or
the `pgserver` Python package, which needs no administrator rights (Python 3.12 or older).

## Oracle

Thin mode, the default, needs no Oracle software. Thick mode is needed, for example, when the
server enforces Native Network Encryption, which thin mode refuses with `DPY-3001`:

1. Install Oracle Instant Client (Basic or Basic Light).
2. Set `APP_DB_ORACLE_THICK_MODE=true`. The client is searched for in
   `APP_DB_ORACLE_CLIENT_DIR`, then `ORACLE_HOME` and `PATH`. On Linux, unless the folder is set,
   it must already be on the system library path (`ldconfig` or `LD_LIBRARY_PATH`).

If no client is found, startup stops and names every folder searched. Thick mode is process-wide
and is set up once, before the first connection. Production schema changes go through reviewed
SQL and a DBA procedure; see `docs/deploy-checklist.md`.

## A second, read-only database

An app sometimes reads another system's tables, such as an HR directory. Give that database its
own `Database` with `read_only=True`:

- every insert, update, delete and schema change is refused with `ReadOnlyDatabaseError`;
- SQLite and PostgreSQL connections are also read-only in the database itself;
- for Oracle, also connect with an account that has only `SELECT` grants;
- its own small pool means a slow external system cannot use up the main pool.

A feature (or module) can set it up in its `register` function. This sketch is a pattern, not
code shipped with the template:

```python
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.platform.database import Database
from app.platform.modules import Registrar
from app.platform.ops.health import HealthCheck
from app.platform.settings import DatabaseSettings


def register(registrar: Registrar) -> None:
    directory = Database(
        "oracle+oracledb://reader@hr-host:1521/?service_name=HR",  # from the feature's settings
        DatabaseSettings(pool_size=3, pool_timeout_seconds=10),
        read_only=True,
    )
    registrar.app.state.directory_db = directory

    def ping() -> None:
        if not directory.ping():
            raise ConnectionError("HR directory database is unreachable")

    registrar.add_health_check(HealthCheck("hr-directory", ping))

    @asynccontextmanager
    async def close(_app: FastAPI) -> AsyncIterator[None]:
        yield
        directory.dispose()

    registrar.add_lifespan(close)
```

Routes then open a session from `request.app.state.directory_db.session_factory()` inside a
synchronous (`def`) route, as with the main database.
