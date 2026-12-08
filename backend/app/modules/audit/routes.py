"""Read-only audit trail for administrators. Events are written by the recorder, never via HTTP."""

from math import ceil
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime
from sqlalchemy.orm import Session

from app.modules.audit.constants import AuditErrorCodes, AuditErrorMessages, AuditMessages
from app.modules.audit.repository import AuditFilters, AuditRepository
from app.modules.audit.schemas import AuditEventOut, AuditEventPage
from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.service import Principal
from app.platform.database import get_session
from app.platform.errors import AppError
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/audit", tags=["audit"])

Admin = Annotated[Principal, Depends(require_role(Role.ADMIN))]
DbSession = Annotated[Session, Depends(get_session)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


@router.get("/events", responses=_errors(400, 401, 403))
def list_events(
    _: Admin,
    session: DbSession,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
    action: Annotated[str | None, Query(max_length=100)] = None,
    outcome: Literal["success", "failure"] | None = None,
    actor: Annotated[str | None, Query(max_length=150)] = None,
    target_type: Annotated[str | None, Query(alias="targetType", max_length=50)] = None,
    target_id: Annotated[str | None, Query(alias="targetId", max_length=100)] = None,
    # Timezone required: stored times are UTC, and a naive value cannot be compared to them.
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
) -> SuccessEnvelope[AuditEventPage]:
    if since is not None and until is not None and since >= until:
        raise AppError(400, AuditErrorMessages.INVALID_RANGE, AuditErrorCodes.INVALID_RANGE)
    filters = AuditFilters(
        action=action,
        outcome=outcome,
        actor=actor.strip() if actor and actor.strip() else None,
        target_type=target_type,
        target_id=target_id,
        since=since,
        until=until,
    )
    rows, total = AuditRepository(session).events(filters, (page - 1) * page_size, page_size)
    result = AuditEventPage(
        items=[AuditEventOut.of(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=ceil(total / page_size),
    )
    return success(result, AuditMessages.EVENTS_LISTED)


@router.get("/actions", responses=_errors(401, 403))
def list_actions(_: Admin, session: DbSession) -> SuccessEnvelope[list[str]]:
    """Distinct recorded actions, for the filter list."""
    return success(AuditRepository(session).actions(), AuditMessages.ACTIONS_LISTED)
