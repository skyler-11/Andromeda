"""Daily deletion of audit events older than AUDIT_RETENTION_DAYS."""

from collections.abc import Callable
from datetime import datetime, timedelta

from fastapi import FastAPI

from app.modules.audit.constants import PURGE_INTERVAL_SECONDS, AuditLogEvents
from app.modules.audit.repository import AuditRepository
from app.platform.database import Database, utcnow
from app.platform.logging import get_logger
from app.platform.modules import LifespanFactory
from app.platform.ops.periodic import periodic_lifespan

JOB_NAME = "audit_retention"


def purge_expired(
    database: Database, retention_days: int, clock: Callable[[], datetime] = utcnow
) -> int:
    if retention_days == 0:
        return 0
    with database.session_factory() as session:
        return AuditRepository(session).purge_before(clock() - timedelta(days=retention_days))


def retention_lifespan(retention_days: int) -> LifespanFactory:
    def purge(app: FastAPI) -> None:
        removed = purge_expired(app.state.database, retention_days)
        if removed:
            get_logger().info(AuditLogEvents.PURGED, removed=removed, retention_days=retention_days)

    return periodic_lifespan(JOB_NAME, PURGE_INTERVAL_SECONDS, purge, AuditLogEvents.PURGE_FAILED)
