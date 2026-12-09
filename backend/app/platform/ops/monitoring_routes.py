"""Metrics, dependency health and alerts (SUPER_ADMIN), and Web Vitals collection (public)."""

import asyncio
from math import ceil
from typing import Annotated, Any, Literal

import anyio.to_thread
from fastapi import APIRouter, Depends, Path, Query, Request, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.platform.audit import AuditEvent, AuditRecorder, get_audit_recorder
from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.rate_limits import limit_by_client
from app.platform.auth.service import Principal
from app.platform.database import get_session, utcnow
from app.platform.errors import AppError
from app.platform.ops.alert_models import OpsAlert
from app.platform.ops.constants import (
    SIGNAL_WINDOW_MINUTES,
    OpsAuditActions,
    OpsErrorCodes,
    OpsErrorMessages,
    OpsMessages,
)
from app.platform.ops.monitoring_schemas import (
    AlertOut,
    AlertPage,
    DependencyOut,
    MetricsOut,
    RuntimeOut,
    RuntimePointOut,
    SignalsOut,
    TrafficPointOut,
    VitalOut,
    VitalsBatch,
)
from app.platform.ops.state import Operations, get_operations
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(tags=["system"])

SuperAdmin = Annotated[Principal, Depends(require_role(Role.SUPER_ADMIN))]
Ops = Annotated[Operations, Depends(get_operations)]
HOUR = 60


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


def _worker_threads() -> tuple[int, int]:
    limiter = anyio.to_thread.current_default_thread_limiter()
    return int(limiter.borrowed_tokens), int(limiter.total_tokens)


def _open_alerts(request: Request) -> int:
    with request.app.state.database.session_factory() as session:
        return session.scalar(select(func.count(OpsAlert.id)).where(OpsAlert.status == "open")) or 0


@router.get("/admin/metrics", responses=_errors(401, 403))
async def metrics(request: Request, _: SuperAdmin, ops: Ops) -> SuccessEnvelope[MetricsOut]:
    # Async so the worker-thread limiter can be read; blocking work goes to a thread.
    workers = _worker_threads()
    runtime = await asyncio.to_thread(
        ops.runtime.snapshot, request.app.state.database.engine, workers
    )
    open_alerts = await asyncio.to_thread(_open_alerts, request)
    result = MetricsOut(
        recent=SignalsOut.of(ops.history.signals(SIGNAL_WINDOW_MINUTES)),
        hour=SignalsOut.of(ops.history.signals(HOUR)),
        in_flight=ops.history.in_flight,
        apdex_threshold_ms=ops.history.threshold,
        traffic=[TrafficPointOut.of(p) for p in ops.history.series()],
        runtime=RuntimeOut.of(runtime),
        runtime_history=[RuntimePointOut.of(s) for s in ops.history.runtime_series()],
        dependencies=[DependencyOut.of(h) for h in ops.health.results()],
        vitals=[VitalOut.of(v) for v in ops.vitals.summary()],
        open_alerts=open_alerts,
    )
    return success(result, OpsMessages.METRICS)


@router.post(
    "/admin/metrics/health-checks",
    responses=_errors(401, 403, 429),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def run_health_checks(_: SuperAdmin, ops: Ops) -> SuccessEnvelope[list[DependencyOut]]:
    """Check every dependency now, instead of waiting for the monitor."""
    results = ops.health.run_due(force=True)
    return success([DependencyOut.of(r) for r in results], OpsMessages.METRICS)


@router.get("/admin/alerts", responses=_errors(401, 403))
def list_alerts(
    request: Request,
    _: SuperAdmin,
    session: Annotated[Session, Depends(get_session)],
    status_: Annotated[Literal["open", "all"], Query(alias="status")] = "open",
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
) -> SuccessEnvelope[AlertPage]:
    conditions = [OpsAlert.status == "open"] if status_ == "open" else []
    total = session.scalar(select(func.count(OpsAlert.id)).where(*conditions)) or 0
    rows = session.scalars(
        select(OpsAlert)
        .where(*conditions)
        # Open first, then critical first, then newest.
        .order_by(
            case((OpsAlert.status == "open", 0), else_=1),
            case((OpsAlert.severity == "critical", 0), else_=1),
            OpsAlert.opened_at.desc(),
            OpsAlert.id.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    result = AlertPage(
        items=[AlertOut.of(a) for a in rows],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=ceil(total / page_size),
        notify=list(request.app.state.settings.alert_emails),
    )
    return success(result, OpsMessages.ALERTS)


@router.post("/admin/alerts/{alert_id}/acknowledge", responses=_errors(401, 403, 404))
def acknowledge_alert(
    alert_id: Annotated[int, Path(ge=1)],
    actor: SuperAdmin,
    ops: Ops,
    session: Annotated[Session, Depends(get_session)],
    audit: Annotated[AuditRecorder, Depends(get_audit_recorder)],
) -> SuccessEnvelope[AlertOut]:
    try:
        alert = ops.alerts.acknowledge(session, alert_id, actor.username, utcnow())
    except LookupError:
        raise AppError(
            404, OpsErrorMessages.ALERT_NOT_FOUND, OpsErrorCodes.ALERT_NOT_FOUND
        ) from None
    audit.record(
        session,
        AuditEvent(
            action=OpsAuditActions.ALERT_ACKNOWLEDGED,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type="alert",
            target_id=str(alert.id),
            details={"rule": alert.rule, "subject": alert.subject},
        ),
    )
    session.commit()
    return success(AlertOut.of(alert), OpsMessages.ALERT_ACKNOWLEDGED)


@router.post(
    "/client-metrics",
    status_code=status.HTTP_202_ACCEPTED,
    responses=_errors(429),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def report_client_metrics(body: VitalsBatch, ops: Ops) -> SuccessEnvelope[None]:
    """Public, so the sign-in page is measured too; rate limited per client."""
    for item in body.items:
        ops.vitals.record(item.page, item.name, item.value)
    return success(None, OpsMessages.CLIENT_METRICS_RECORDED, code=202)
