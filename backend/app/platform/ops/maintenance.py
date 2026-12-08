"""Maintenance mode: administrators keep working while everyone else sees a maintenance page.

The setting is stored in the database so it survives restarts, and cached in memory, which is
exact for the single Uvicorn worker. With more processes each would only see its own changes.
"""

import json
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy.orm import Session

from app.platform.auth.models import ROLE_RANK, Role
from app.platform.database import Database
from app.platform.errors import AppError
from app.platform.logging import get_logger
from app.platform.ops.constants import (
    MAINTENANCE_KEY,
    OpsErrorCodes,
    OpsErrorMessages,
    OpsLogEvents,
)
from app.platform.ops.models import AppState

# Roles that can still use the app during maintenance.
BYPASS_ROLE = Role.ADMIN
# After a failed read, how long to report "off" before reading again (avoids a log per request).
LOAD_RETRY_SECONDS = 30


@dataclass(frozen=True)
class MaintenanceStatus:
    enabled: bool = False
    message: str | None = None
    since: datetime | None = None
    changed_by: str | None = None


class MaintenanceMode:
    def __init__(self, database: Database) -> None:
        self._database = database
        self._lock = threading.Lock()
        # Serializes changes so the cache always ends up matching the last commit.
        self._write_lock = threading.Lock()
        self._status: MaintenanceStatus | None = None
        self._retry_at = 0.0

    def status(self) -> MaintenanceStatus:
        """Loaded once. If the database cannot be read, report off and retry a little later."""
        with self._lock:
            if self._status is not None:
                return self._status
            if time.monotonic() < self._retry_at:
                return MaintenanceStatus()
        try:
            with self._database.session_factory() as session:
                loaded = _read(session)
        except Exception:
            with self._lock:
                self._retry_at = time.monotonic() + LOAD_RETRY_SECONDS
            get_logger().warning(OpsLogEvents.MAINTENANCE_LOAD_FAILED, exc_info=True)
            return MaintenanceStatus()
        with self._lock:
            # A change committed while this read was in flight wins.
            if self._status is None:
                self._status = loaded
            return self._status

    def change(
        self,
        session: Session,
        enabled: bool,
        message: str | None,
        actor: str,
        now: datetime,
        record: Callable[[Session], None],
    ) -> MaintenanceStatus:
        """Store and commit the change (with `record`, e.g. an audit event), then cache it."""
        with self._write_lock:
            status = MaintenanceStatus(enabled, message if enabled else None, now, actor)
            value = json.dumps({"enabled": enabled, "message": status.message})
            row = session.get(AppState, MAINTENANCE_KEY)
            if row is None:
                session.add(
                    AppState(key=MAINTENANCE_KEY, value=value, updated_at=now, updated_by=actor)
                )
            else:
                row.value, row.updated_at, row.updated_by = value, now, actor
            record(session)
            session.commit()
            with self._lock:
                self._status = status
        get_logger().info(OpsLogEvents.MAINTENANCE_CHANGED, enabled=enabled, by=actor)
        return status

    def require_available(self, role: Role | None) -> None:
        """Raise 503 MAINTENANCE unless maintenance is off or the role may bypass it."""
        status = self.status()
        if not status.enabled:
            return
        if role is not None and ROLE_RANK[role] >= ROLE_RANK[BYPASS_ROLE]:
            return
        raise AppError(
            503, status.message or OpsErrorMessages.MAINTENANCE, OpsErrorCodes.MAINTENANCE
        )


def _read(session: Session) -> MaintenanceStatus:
    row = session.get(AppState, MAINTENANCE_KEY)
    if row is None:
        return MaintenanceStatus()
    data = json.loads(row.value)
    enabled = bool(data.get("enabled"))
    message = data.get("message") if enabled else None
    return MaintenanceStatus(
        enabled, message if isinstance(message, str) else None, row.updated_at, row.updated_by
    )
