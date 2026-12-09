"""Audit trail for administrators. Events are written by the recorder, never via HTTP.

Administrators read the trail; super administrators may also export it and delete old events.
"""

from math import ceil
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.modules.audit.constants import (
    EXPORT_MAX_ROWS,
    PURGE_CONFIRM_WORD,
    AuditActions,
    AuditErrorCodes,
    AuditErrorMessages,
    AuditMessages,
)
from app.modules.audit.export import csv_export, xlsx_export
from app.modules.audit.repository import AuditFilters, AuditRepository
from app.modules.audit.schemas import (
    AuditEventOut,
    AuditEventPage,
    AuditPurgeRequest,
    AuditPurgeResult,
)
from app.platform.audit import AuditEvent, AuditRecorder, get_audit_recorder
from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.service import Principal
from app.platform.database import get_session
from app.platform.errors import AppError
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success
from app.platform.tabular import attachment, download_responses

router = APIRouter(prefix="/audit", tags=["audit"])

Admin = Annotated[Principal, Depends(require_role(Role.ADMIN))]
DbSession = Annotated[Session, Depends(get_session)]
SuperAdmin = Annotated[Principal, Depends(require_role(Role.SUPER_ADMIN))]
Recorder = Annotated[AuditRecorder, Depends(get_audit_recorder)]
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


def event_filters(
    action: Annotated[str | None, Query(max_length=100)] = None,
    outcome: Literal["success", "failure"] | None = None,
    actor: Annotated[str | None, Query(max_length=150)] = None,
    target_type: Annotated[str | None, Query(alias="targetType", max_length=50)] = None,
    target_id: Annotated[str | None, Query(alias="targetId", max_length=100)] = None,
    # Timezone required: stored times are UTC, and a naive value cannot be compared to them.
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
) -> AuditFilters:
    if since is not None and until is not None and since >= until:
        raise AppError(400, AuditErrorMessages.INVALID_RANGE, AuditErrorCodes.INVALID_RANGE)
    return AuditFilters(
        action=action,
        outcome=outcome,
        actor=actor.strip() if actor and actor.strip() else None,
        target_type=target_type,
        target_id=target_id,
        since=since,
        until=until,
    )


Filters = Annotated[AuditFilters, Depends(event_filters)]


@router.get("/events", responses=_errors(400, 401, 403))
def list_events(
    _: Admin,
    session: DbSession,
    filters: Filters,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
) -> SuccessEnvelope[AuditEventPage]:
    rows, total = AuditRepository(session).events(filters, (page - 1) * page_size, page_size)
    result = AuditEventPage(
        items=[AuditEventOut.of(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=ceil(total / page_size),
    )
    return success(result, AuditMessages.EVENTS_LISTED)


@router.get(
    "/events/export",
    response_class=StreamingResponse,
    responses=download_responses("text/csv", XLSX) | _errors(400, 401, 403),
)
def export_events(
    request: Request,
    actor: SuperAdmin,
    session: DbSession,
    audit: Recorder,
    filters: Filters,
    format: Literal["csv", "xlsx"] = "csv",
) -> Response:
    """Matching events oldest first, the same filters as the list."""
    repository = AuditRepository(session)
    total = repository.count(filters)
    if total > EXPORT_MAX_ROWS:
        raise AppError(
            400,
            AuditErrorMessages.TOO_MANY.format(limit=EXPORT_MAX_ROWS),
            AuditErrorCodes.TOO_MANY,
        )
    entries = repository.export(filters, EXPORT_MAX_ROWS)
    audit.record(
        session,
        AuditEvent(
            action=AuditActions.EXPORTED,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type="audit",
            details={"format": format, "rows": len(entries)},
        ),
    )
    session.commit()
    stamp = request.app.state.auth.clock().strftime("%Y%m%d-%H%M%S")
    filename = f"{request.app.state.settings.short_name}-audit-{stamp}.{format}"
    if format == "xlsx":
        return Response(xlsx_export(entries), media_type=XLSX, headers=attachment(filename))
    return StreamingResponse(
        csv_export(entries), media_type="text/csv; charset=utf-8", headers=attachment(filename)
    )


@router.post("/events/purge", responses=_errors(400, 401, 403))
def purge_events(
    request: Request,
    body: AuditPurgeRequest,
    actor: SuperAdmin,
    session: DbSession,
    audit: Recorder,
) -> SuccessEnvelope[AuditPurgeResult]:
    """Delete events before a cut-off now, instead of waiting for the retention job."""
    if body.confirm != PURGE_CONFIRM_WORD:
        raise AppError(400, AuditErrorMessages.PURGE_CONFIRM, AuditErrorCodes.PURGE_NOT_CONFIRMED)
    if body.before > request.app.state.auth.clock():
        raise AppError(400, AuditErrorMessages.PURGE_FUTURE, AuditErrorCodes.PURGE_FUTURE)
    deleted = AuditRepository(session).delete_before(body.before)
    # Recorded after the delete, so this event itself is kept.
    audit.record(
        session,
        AuditEvent(
            action=AuditActions.PURGED,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type="audit",
            details={"before": body.before.isoformat(), "deleted": deleted},
        ),
    )
    session.commit()
    return success(AuditPurgeResult(deleted=deleted), AuditMessages.PURGED)


@router.get("/actions", responses=_errors(401, 403))
def list_actions(_: Admin, session: DbSession) -> SuccessEnvelope[list[str]]:
    """Distinct recorded actions, for the filter list."""
    return success(AuditRepository(session).actions(), AuditMessages.ACTIONS_LISTED)
