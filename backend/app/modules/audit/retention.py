"""Daily deletion of audit events older than AUDIT_RETENTION_DAYS."""

import asyncio
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta

from fastapi import FastAPI

from app.modules.audit.constants import PURGE_INTERVAL_SECONDS, AuditLogEvents
from app.modules.audit.repository import AuditRepository
from app.platform.database import Database, utcnow
from app.platform.logging import get_logger
from app.platform.modules import LifespanFactory


def purge_expired(
    database: Database, retention_days: int, clock: Callable[[], datetime] = utcnow
) -> int:
    if retention_days == 0:
        return 0
    with database.session_factory() as session:
        return AuditRepository(session).purge_before(clock() - timedelta(days=retention_days))


def retention_lifespan(retention_days: int) -> LifespanFactory:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        task = asyncio.create_task(_purge_forever(app.state.database, retention_days))
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    return lifespan


async def _purge_forever(database: Database, retention_days: int) -> None:
    log = get_logger()
    while True:
        try:
            # Blocking database work stays off the event loop.
            removed = await asyncio.to_thread(purge_expired, database, retention_days)
            if removed:
                log.info(AuditLogEvents.PURGED, removed=removed, retention_days=retention_days)
        except Exception:
            log.exception(AuditLogEvents.PURGE_FAILED)
        await asyncio.sleep(PURGE_INTERVAL_SECONDS)
