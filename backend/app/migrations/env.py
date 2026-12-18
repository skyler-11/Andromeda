"""Central Alembic environment: one ordered revision history for the platform and all modules."""

from logging.config import fileConfig
from typing import Any, Literal

from alembic import context
from alembic.autogenerate.api import AutogenContext
from sqlalchemy.engine import Connection, Dialect

# Import every model module here, including optional modules' models, so the single history
# sees all tables whether or not a module is enabled.
import app.features.requests.models  # noqa: F401
import app.modules.audit.models  # noqa: F401
import app.modules.calendar.models  # noqa: F401
import app.modules.email.models  # noqa: F401
import app.modules.spreadsheet_import.models  # noqa: F401
import app.platform.auth.models  # noqa: F401
import app.platform.ops.alert_models  # noqa: F401
import app.platform.ops.models  # noqa: F401
from app.platform.database import Base, Database, UtcDateTime
from app.platform.settings import DatabaseSettings, PlatformSettings

config = context.config
if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def _url() -> str:
    return config.get_main_option("sqlalchemy.url") or PlatformSettings().database_url


def _render_item(type_: str, obj: Any, autogen_context: AutogenContext) -> str | Literal[False]:
    # Revisions must not import app code, so app column types render as their stored type.
    if type_ == "type" and isinstance(obj, UtcDateTime):
        return "sa.TIMESTAMP()"
    return False


def _run(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        render_as_batch=connection.dialect.name == "sqlite",
        render_item=_render_item,
        compare_type=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def _pin_offline_server_version(dialect: Dialect) -> None:
    # Offline there is no server to ask, so SQLAlchemy would assume the newest Oracle (native
    # BOOLEAN exists only from 23). Target 19 unless `-x oracle_version=23` says otherwise.
    if dialect.name != "oracle":
        return
    wanted = context.get_x_argument(as_dictionary=True).get("oracle_version", "19")
    version = tuple(int(part) for part in wanted.split("."))
    dialect.server_version_info = version
    dialect.supports_native_boolean = version >= (23,)
    dialect.supports_identity_columns = version >= (12,)


def run_offline() -> None:
    """Emit SQL for review (for example the Oracle DBA procedure) without connecting."""
    context.configure(
        url=_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    _pin_offline_server_version(context.get_context().dialect)
    with context.begin_transaction():
        context.run_migrations()


def run_online() -> None:
    connection = config.attributes.get("connection")
    if connection is not None:
        _run(connection)
        return
    database = Database(_url(), DatabaseSettings())
    try:
        with database.engine.connect() as connection:
            if connection.dialect.name == "sqlite":
                # Batch migrations copy and drop tables, which checked foreign keys would refuse
                # or cascade. The pragma only takes effect outside a transaction.
                connection.exec_driver_sql("PRAGMA foreign_keys = OFF")
                connection.commit()
            _run(connection)
    finally:
        database.dispose()


if context.is_offline_mode():
    run_offline()
else:
    run_online()
