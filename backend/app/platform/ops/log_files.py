"""Server log retention: list the log files, download a range, delete old rotated files."""

from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import AwareDatetime, Field
from sqlalchemy.orm import Session

from app.platform.audit import AuditEvent, AuditRecorder, get_audit_recorder
from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.service import Principal
from app.platform.database import get_session
from app.platform.errors import AppError
from app.platform.logging import get_logger, log_file_path
from app.platform.ops.constants import (
    OpsAuditActions,
    OpsErrorCodes,
    OpsErrorMessages,
    OpsLogEvents,
    OpsMessages,
)
from app.platform.ops.logs import LEVELS, LevelName, LogEntry, level_rank, parse_line
from app.platform.responses import ApiModel, ErrorEnvelope, SuccessEnvelope, success
from app.platform.tabular import attachment, csv_chunks, download_responses

router = APIRouter(tags=["system"])

SuperAdmin = Annotated[Principal, Depends(require_role(Role.SUPER_ADMIN))]
CONFIRM_WORD = "DELETE"
EXPORT_COLUMNS = ("timestamp", "level", "event", "logger", "requestId", "fields")


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


class LogFileOut(ApiModel):
    name: str
    size_bytes: int
    modified_at: datetime
    # The file being written to; it is never deleted.
    active: bool


class LogFiles(ApiModel):
    available: bool
    files: list[LogFileOut]


class LogPurgeRequest(ApiModel):
    # Rotated files last written before this time are deleted.
    before: AwareDatetime
    confirm: str = Field(max_length=20)


class LogPurgeResult(ApiModel):
    deleted: list[str]
    freed_bytes: int


def log_files(active: Path) -> list[Path]:
    """Oldest first: `app.log.N` … `app.log.1`, then the active `app.log`."""
    rotated: list[tuple[int, Path]] = []
    for path in active.parent.glob(f"{active.name}.*"):
        suffix = path.name.removeprefix(f"{active.name}.")
        if suffix.isdigit():
            rotated.append((int(suffix), path))
    ordered = [path for _, path in sorted(rotated, reverse=True)]
    return [*ordered, active] if active.exists() else ordered


def _modified(path: Path) -> datetime:
    return datetime.fromtimestamp(path.stat().st_mtime, UTC)


def _time(entry: LogEntry) -> datetime | None:
    if entry.timestamp is None:
        return None
    try:
        value = datetime.fromisoformat(entry.timestamp)
    except ValueError:
        return None
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def matching_entries(
    files: list[Path], since: datetime | None, until: datetime | None, level: str
) -> Iterator[LogEntry]:
    minimum = LEVELS.index(level)
    for path in files:
        try:
            handle = path.open(encoding="utf-8", errors="replace")
        except FileNotFoundError:
            # Rotated away between listing and reading.
            continue
        with handle:
            for line in handle:
                entry = parse_line(line)
                if entry is None or level_rank(entry.level) < minimum:
                    continue
                when = _time(entry)
                if (since or until) and when is None:
                    continue
                if since and when and when < since:
                    continue
                if until and when and when >= until:
                    continue
                yield entry


def _jsonl(entries: Iterator[LogEntry]) -> Iterator[str]:
    for entry in entries:
        yield entry.model_dump_json(by_alias=True) + "\n"


def _csv(entries: Iterator[LogEntry]) -> Iterator[str]:
    rows = (
        (e.timestamp, e.level, e.event, e.logger, e.request_id, _fields(e.fields)) for e in entries
    )
    return csv_chunks(EXPORT_COLUMNS, rows)


def _fields(fields: dict[str, str]) -> str:
    return "; ".join(f"{key}={value}" for key, value in fields.items())


@router.get("/admin/logs/files", responses=_errors(401, 403))
def list_log_files(request: Request, _: SuperAdmin) -> SuccessEnvelope[LogFiles]:
    active = log_file_path(request.app.state.settings)
    if active is None:
        return success(LogFiles(available=False, files=[]), OpsMessages.LOG_FILES)
    files = [
        LogFileOut(
            name=path.name,
            size_bytes=path.stat().st_size,
            modified_at=_modified(path),
            active=path == active,
        )
        for path in reversed(log_files(active))
    ]
    return success(LogFiles(available=True, files=files), OpsMessages.LOG_FILES)


@router.get(
    "/admin/logs/export",
    response_class=StreamingResponse,
    responses=download_responses("text/csv", "application/x-ndjson") | _errors(400, 401, 403, 404),
)
def export_logs(
    request: Request,
    actor: SuperAdmin,
    session: Annotated[Session, Depends(get_session)],
    audit: Annotated[AuditRecorder, Depends(get_audit_recorder)],
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
    level: LevelName = "debug",
    format: Literal["csv", "jsonl"] = "csv",
) -> StreamingResponse:
    """Every matching line from the active and rotated files, oldest first."""
    if since is not None and until is not None and since >= until:
        raise AppError(400, OpsErrorMessages.INVALID_RANGE, OpsErrorCodes.INVALID_RANGE)
    settings = request.app.state.settings
    active = log_file_path(settings)
    if active is None:
        raise AppError(404, OpsErrorMessages.LOGS_UNAVAILABLE, OpsErrorCodes.LOGS_UNAVAILABLE)
    details = {
        "format": format,
        "level": level,
        "since": since.isoformat() if since else None,
        "until": until.isoformat() if until else None,
    }
    audit.record(
        session,
        AuditEvent(
            action=OpsAuditActions.LOGS_EXPORTED,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type="logs",
            details=details,
        ),
    )
    session.commit()
    get_logger().info(OpsLogEvents.LOGS_EXPORTED, **details)
    entries = matching_entries(log_files(active), since, until, level)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    filename = f"{settings.short_name}-logs-{stamp}.{format}"
    if format == "jsonl":
        return StreamingResponse(
            _jsonl(entries), media_type="application/x-ndjson", headers=attachment(filename)
        )
    return StreamingResponse(
        _csv(entries), media_type="text/csv; charset=utf-8", headers=attachment(filename)
    )


@router.post("/admin/logs/purge", responses=_errors(400, 401, 403, 404))
def purge_logs(
    request: Request,
    body: LogPurgeRequest,
    actor: SuperAdmin,
    session: Annotated[Session, Depends(get_session)],
    audit: Annotated[AuditRecorder, Depends(get_audit_recorder)],
) -> SuccessEnvelope[LogPurgeResult]:
    if body.confirm != CONFIRM_WORD:
        raise AppError(400, OpsErrorMessages.PURGE_CONFIRM, OpsErrorCodes.PURGE_NOT_CONFIRMED)
    active = log_file_path(request.app.state.settings)
    if active is None:
        raise AppError(404, OpsErrorMessages.LOGS_UNAVAILABLE, OpsErrorCodes.LOGS_UNAVAILABLE)
    deleted: list[str] = []
    freed = 0
    for path in log_files(active):
        if path == active or _modified(path) >= body.before:
            continue
        size = path.stat().st_size
        path.unlink(missing_ok=True)
        deleted.append(path.name)
        freed += size
    audit.record(
        session,
        AuditEvent(
            action=OpsAuditActions.LOGS_PURGED,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type="logs",
            details={"before": body.before.isoformat(), "files": len(deleted), "bytes": freed},
        ),
    )
    session.commit()
    get_logger().info(OpsLogEvents.LOGS_PURGED, files=deleted, freed_bytes=freed)
    return success(LogPurgeResult(deleted=deleted, freed_bytes=freed), OpsMessages.LOGS_PURGED)
