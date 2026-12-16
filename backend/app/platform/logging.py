"""Structured logging for the app and the libraries it uses.

Every line is one JSON object (or a readable console line in development) with a timestamp, level,
`event`, the app name and, during a request, its `request_id`, the client's address (`client_ip`)
and, once signed in, the user (`user`, `user_id`). Uvicorn's and SQLAlchemy's own
log records go through the same formatting, so a log file has one consistent shape. With
`APP_LOG_DIR` set, lines are also written to `<dir>/<short_name>.log`, rotated by size; the file is
always JSON so System Health can read it back.
"""

import logging
import logging.handlers
import sys
from pathlib import Path

import structlog

from app.platform.redaction import redact_event
from app.platform.request_context import current_request
from app.platform.settings import PlatformSettings

# Marks handlers added here, so configuring again (tests, reloads) replaces rather than stacks them.
_OWNED = "_andromeda_handler"
# Library loggers routed through the shared format. Uvicorn's access log is replaced by the
# app's own `http_request` line, which names the route template rather than the raw URL.
_LIBRARY_LOGGERS = ("uvicorn", "uvicorn.error", "uvicorn.access", "sqlalchemy")


def log_file_path(settings: PlatformSettings) -> Path | None:
    if settings.log_dir is None:
        return None
    return settings.log_dir / f"{settings.short_name}.log"


def _add_request_identity(
    _: object, __: str, event_dict: structlog.typing.EventDict
) -> structlog.typing.EventDict:
    """Adds who made the current request and from where, so every line during it says so."""
    context = current_request()
    if context.client_ip:
        event_dict.setdefault("client_ip", context.client_ip)
    if context.user.username is not None:
        event_dict.setdefault("user", context.user.username)
        event_dict.setdefault("user_id", context.user.user_id)
    return event_dict


def _shared_processors() -> list[structlog.typing.Processor]:
    return [
        structlog.contextvars.merge_contextvars,
        _add_request_identity,
        structlog.stdlib.add_log_level,
        structlog.stdlib.add_logger_name,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        redact_event,
    ]


def _formatter(json: bool) -> logging.Formatter:
    renderer: structlog.typing.Processor = (
        structlog.processors.JSONRenderer() if json else structlog.dev.ConsoleRenderer()
    )
    return structlog.stdlib.ProcessorFormatter(
        foreign_pre_chain=_shared_processors(),
        processors=[
            structlog.stdlib.ProcessorFormatter.remove_processors_meta,
            structlog.processors.format_exc_info,
            # Again after formatting, so tracebacks are scrubbed too.
            redact_event,
            renderer,
        ],
    )


def _handlers(settings: PlatformSettings) -> list[logging.Handler]:
    console = logging.StreamHandler(sys.stdout)
    console.setFormatter(_formatter(settings.log_json))
    handlers: list[logging.Handler] = [console]
    path = log_file_path(settings)
    if path is not None:
        path.parent.mkdir(parents=True, exist_ok=True)
        file = logging.handlers.RotatingFileHandler(
            path,
            maxBytes=settings.log_file_max_mb * 1024 * 1024,
            backupCount=settings.log_file_backups,
            encoding="utf-8",
            # Opened on first write, so a read-only check of settings never creates the file.
            delay=True,
        )
        file.setFormatter(_formatter(json=True))
        handlers.append(file)
    for handler in handlers:
        setattr(handler, _OWNED, True)
    return handlers


def configure_logging(settings: PlatformSettings) -> None:
    level = logging.getLevelName(settings.log_level.upper())
    root = logging.getLogger()
    for handler in [h for h in root.handlers if getattr(h, _OWNED, False)]:
        root.removeHandler(handler)
        handler.close()
    for handler in _handlers(settings):
        root.addHandler(handler)
    root.setLevel(level)
    for name in _LIBRARY_LOGGERS:
        library = logging.getLogger(name)
        # Uvicorn installs its own handlers before calling the app factory; route them here.
        library.handlers.clear()
        library.propagate = True
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    # SQL statements are only for local debugging (APP_LOG_LEVEL=DEBUG is not enough on its own).
    logging.getLogger("sqlalchemy").setLevel(logging.WARNING)

    structlog.configure(
        processors=[
            *_shared_processors(),
            structlog.stdlib.ProcessorFormatter.wrap_for_formatter,
        ],
        wrapper_class=structlog.make_filtering_bound_logger(level),
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=False,
    )
    structlog.contextvars.bind_contextvars(app=settings.short_name)


def get_logger() -> structlog.typing.FilteringBoundLogger:
    logger: structlog.typing.FilteringBoundLogger = structlog.get_logger("app")
    return logger
