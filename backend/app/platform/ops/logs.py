"""Browser error reports into the server log, and a read-back of the log file for System Health."""

import json
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import Field

from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.rate_limits import limit_by_client
from app.platform.auth.service import Principal
from app.platform.logging import get_logger, log_file_path
from app.platform.ops.constants import OpsLogEvents, OpsMessages
from app.platform.responses import ApiModel, ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(tags=["system"])

# Only the end of the file is read, so a large log never slows the page down.
TAIL_BYTES = 2 * 1024 * 1024
MAX_ENTRIES = 500
FIELD_MAX = 4000
LEVELS = ("debug", "info", "warning", "error", "critical")
LevelName = Literal["debug", "info", "warning", "error", "critical"]
# Keys shown as columns rather than in `fields`.
_COLUMNS = {"timestamp", "level", "event", "request_id", "logger", "app"}


class ClientErrorReport(ApiModel):
    kind: Literal["error", "unhandledrejection", "render"]
    message: str = Field(max_length=500)
    # The page's path without query or fragment; the frontend strips them.
    path: str = Field(max_length=500)
    stack: str | None = Field(default=None, max_length=FIELD_MAX)
    app_version: str | None = Field(default=None, max_length=50)


class LogEntry(ApiModel):
    timestamp: str | None
    level: str
    event: str
    logger: str | None
    request_id: str | None
    # Everything else on the line, as text.
    fields: dict[str, str]


class LogTail(ApiModel):
    # False when APP_LOG_DIR is not set, so logs go to the console only.
    available: bool
    file: str | None
    entries: list[LogEntry]


@router.post(
    "/client-errors",
    status_code=status.HTTP_202_ACCEPTED,
    responses={429: {"model": ErrorEnvelope}},
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def report_client_error(body: ClientErrorReport) -> SuccessEnvelope[None]:
    """Public, so crashes on the sign-in page are reported too; rate limited per client."""
    get_logger().warning(
        OpsLogEvents.CLIENT_ERROR,
        kind=body.kind,
        message=body.message,
        path=body.path.split("?", 1)[0].split("#", 1)[0],
        stack=body.stack,
        app_version=body.app_version,
    )
    return success(None, OpsMessages.CLIENT_ERROR_RECORDED, code=202)


@router.get("/admin/logs", responses={401: {"model": ErrorEnvelope}, 403: {"model": ErrorEnvelope}})
def read_logs(
    request: Request,
    _: Annotated[Principal, Depends(require_role(Role.SUPER_ADMIN))],
    level: LevelName = "info",
    search: Annotated[str | None, Query(max_length=100)] = None,
    request_id: Annotated[str | None, Query(alias="requestId", max_length=64)] = None,
    limit: Annotated[int, Query(ge=1, le=MAX_ENTRIES)] = 200,
) -> SuccessEnvelope[LogTail]:
    path = log_file_path(request.app.state.settings)
    if path is None:
        return success(LogTail(available=False, file=None, entries=[]), OpsMessages.LOGS)
    minimum = LEVELS.index(level)
    needle = search.lower() if search else None
    entries: deque[LogEntry] = deque(maxlen=limit)
    for line in _tail(path):
        entry = parse_line(line)
        if entry is None or level_rank(entry.level) < minimum:
            continue
        if request_id and entry.request_id != request_id:
            continue
        if needle and needle not in line.lower():
            continue
        entries.append(entry)
    result = LogTail(available=True, file=path.name, entries=list(reversed(entries)))
    return success(result, OpsMessages.LOGS)


def _tail(path: Path) -> list[str]:
    try:
        with path.open("rb") as handle:
            handle.seek(0, 2)
            size = handle.tell()
            handle.seek(max(0, size - TAIL_BYTES))
            data = handle.read()
    except FileNotFoundError:
        return []
    lines = data.decode("utf-8", errors="replace").splitlines()
    # The first line may be cut in half by the seek.
    return lines[1:] if len(data) == TAIL_BYTES and lines else lines


def level_rank(level: str) -> int:
    return LEVELS.index(level) if level in LEVELS else 0


def _text(value: Any) -> str:
    text = value if isinstance(value, str) else json.dumps(value, default=str)
    return text[:FIELD_MAX]


def parse_line(line: str) -> LogEntry | None:
    try:
        data = json.loads(line)
    except ValueError:
        return None
    if not isinstance(data, dict):
        return None
    timestamp = data.get("timestamp")
    return LogEntry(
        timestamp=timestamp if isinstance(timestamp, str) else _iso(timestamp),
        level=str(data.get("level", "info")).lower(),
        event=_text(data.get("event", "")),
        logger=data.get("logger") if isinstance(data.get("logger"), str) else None,
        request_id=data.get("request_id") if isinstance(data.get("request_id"), str) else None,
        fields={key: _text(value) for key, value in data.items() if key not in _COLUMNS},
    )


def _iso(value: Any) -> str | None:
    return value.isoformat() if isinstance(value, datetime) else None
