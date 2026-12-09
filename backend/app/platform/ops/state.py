"""Process-wide operations state, created once by the composition root."""

from dataclasses import dataclass, field
from datetime import datetime

from fastapi import Request

from app.platform.database import Database, utcnow
from app.platform.ops.alerts import AlertService
from app.platform.ops.backup import BackupService
from app.platform.ops.health import HealthCheck, HealthChecks
from app.platform.ops.history import TrafficHistory
from app.platform.ops.jobs import JobMonitor
from app.platform.ops.maintenance import MaintenanceMode
from app.platform.ops.metrics import RequestMetrics
from app.platform.ops.runtime import RuntimeProbe, RuntimeSnapshot
from app.platform.ops.vitals import WebVitals


@dataclass
class Operations:
    maintenance: MaintenanceMode
    backups: BackupService
    history: TrafficHistory
    alerts: AlertService
    metrics: RequestMetrics = field(default_factory=RequestMetrics)
    jobs: JobMonitor = field(default_factory=JobMonitor)
    health: HealthChecks = field(default_factory=HealthChecks)
    vitals: WebVitals = field(default_factory=WebVitals)
    runtime: RuntimeProbe = field(default_factory=RuntimeProbe)
    started_at: datetime = field(default_factory=utcnow)
    # The monitor's latest reading, so pages never wait on slow checks.
    last_runtime: RuntimeSnapshot | None = None

    @classmethod
    def create(
        cls,
        database: Database,
        backups: BackupService,
        history: TrafficHistory,
        alerts: AlertService,
    ) -> "Operations":
        operations = cls(
            maintenance=MaintenanceMode(database),
            backups=backups,
            history=history,
            alerts=alerts,
        )
        operations.health.add(
            HealthCheck("Database", lambda: _require(database.ping()), critical=True)
        )
        return operations


class DependencyDown(RuntimeError):
    pass


def _require(ok: bool) -> None:
    if not ok:
        raise DependencyDown


def get_operations(request: Request) -> Operations:
    operations: Operations = request.app.state.ops
    return operations


def get_maintenance(request: Request) -> MaintenanceMode:
    return get_operations(request).maintenance
