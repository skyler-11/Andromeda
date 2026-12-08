"""System Health, maintenance mode and backups. SUPER_ADMIN only."""

import platform
import time
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.platform.audit import AuditEvent, AuditRecorder, get_audit_recorder
from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.rate_limits import limit_by_client
from app.platform.auth.service import Principal
from app.platform.database import Database, get_database, get_session, utcnow
from app.platform.errors import AppError
from app.platform.ops.backup import BackupBusyError, BackupUnavailableError
from app.platform.ops.constants import (
    OpsAuditActions,
    OpsErrorCodes,
    OpsErrorMessages,
    OpsMessages,
)
from app.platform.ops.schemas import (
    AppInfo,
    BackupItem,
    BackupList,
    DatabaseInfo,
    JobInfo,
    MaintenanceAdminInfo,
    MaintenanceRequest,
    RecentError,
    RouteMetric,
    SystemStatus,
)
from app.platform.ops.state import Operations, get_operations
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success
from app.platform.version import PLATFORM_VERSION

router = APIRouter(prefix="/admin", tags=["system"])

SuperAdmin = Annotated[Principal, Depends(require_role(Role.SUPER_ADMIN))]
Ops = Annotated[Operations, Depends(get_operations)]
Audit = Annotated[AuditRecorder, Depends(get_audit_recorder)]
DbSession = Annotated[Session, Depends(get_session)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


def _audit(audit: Audit, session: Session, actor: Principal, action: str, **details: Any) -> None:
    event = AuditEvent(
        action=action, actor_id=actor.user_id, actor_username=actor.username, details=details
    )
    audit.record(session, event)


def _database_info(database: Database) -> DatabaseInfo:
    started = time.perf_counter()
    up = database.ping()
    latency = round((time.perf_counter() - started) * 1000, 1) if up else None
    return DatabaseInfo(dialect=database.engine.dialect.name, up=up, latency_ms=latency)


@router.get("/system", responses=_errors(401, 403))
def system_status(
    request: Request,
    _: SuperAdmin,
    ops: Ops,
    database: Annotated[Database, Depends(get_database)],
) -> SuccessEnvelope[SystemStatus]:
    state = request.app.state
    now = utcnow()
    backups = ops.backups.list() if ops.backups.available else []
    result = SystemStatus(
        app=AppInfo(
            name=state.settings.name,
            version=state.app_version,
            platform_version=PLATFORM_VERSION,
            environment=state.settings.environment,
            python_version=platform.python_version(),
            started_at=ops.started_at,
            uptime_seconds=max(0, int((now - ops.started_at).total_seconds())),
        ),
        database=_database_info(database),
        modules=list(state.enabled_modules),
        maintenance=MaintenanceAdminInfo.of(ops.maintenance.status()),
        jobs=[JobInfo.of(job) for job in ops.jobs.snapshot()],
        routes=[RouteMetric.of(item) for item in ops.metrics.routes()],
        recent_errors=[RecentError.of(item) for item in ops.metrics.recent_errors()],
        backups_available=ops.backups.available,
        latest_backup=BackupItem.of(backups[0]) if backups else None,
    )
    return success(result, OpsMessages.SYSTEM_STATUS)


@router.put("/maintenance", responses=_errors(401, 403))
def set_maintenance(
    body: MaintenanceRequest,
    request: Request,
    actor: SuperAdmin,
    ops: Ops,
    session: DbSession,
    audit: Audit,
) -> SuccessEnvelope[MaintenanceAdminInfo]:
    def record(db: Session) -> None:
        _audit(audit, db, actor, OpsAuditActions.MAINTENANCE, enabled=body.enabled)

    now = request.app.state.auth.clock()
    status_ = ops.maintenance.change(
        session, body.enabled, body.message, actor.username, now, record
    )
    message = OpsMessages.MAINTENANCE_ON if body.enabled else OpsMessages.MAINTENANCE_OFF
    return success(MaintenanceAdminInfo.of(status_), message)


@router.get("/backups", responses=_errors(401, 403))
def list_backups(request: Request, _: SuperAdmin, ops: Ops) -> SuccessEnvelope[BackupList]:
    settings = request.app.state.settings
    result = BackupList(
        available=ops.backups.available,
        interval_hours=settings.backup_interval_hours,
        keep=settings.backup_keep,
        items=[BackupItem.of(item) for item in ops.backups.list()],
    )
    return success(result, OpsMessages.BACKUPS)


@router.post(
    "/backups",
    status_code=status.HTTP_201_CREATED,
    responses=_errors(401, 403, 409, 429),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def create_backup(
    actor: SuperAdmin, ops: Ops, session: DbSession, audit: Audit
) -> SuccessEnvelope[BackupItem]:
    try:
        info = ops.backups.create("manual", wait=False)
    except BackupUnavailableError:
        raise AppError(
            409, OpsErrorMessages.BACKUP_UNAVAILABLE, OpsErrorCodes.BACKUP_UNAVAILABLE
        ) from None
    except BackupBusyError:
        raise AppError(409, OpsErrorMessages.BACKUP_BUSY, OpsErrorCodes.BACKUP_BUSY) from None
    _audit(audit, session, actor, OpsAuditActions.BACKUP, name=info.name)
    session.commit()
    return success(BackupItem.of(info), OpsMessages.BACKUP_CREATED, code=201)
