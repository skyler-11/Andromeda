"""Process-wide operations state, created once by the composition root."""

from dataclasses import dataclass, field
from datetime import datetime

from fastapi import Request

from app.platform.database import Database, utcnow
from app.platform.ops.backup import BackupService
from app.platform.ops.jobs import JobMonitor
from app.platform.ops.maintenance import MaintenanceMode
from app.platform.ops.metrics import RequestMetrics


@dataclass
class Operations:
    maintenance: MaintenanceMode
    backups: BackupService
    metrics: RequestMetrics = field(default_factory=RequestMetrics)
    jobs: JobMonitor = field(default_factory=JobMonitor)
    started_at: datetime = field(default_factory=utcnow)

    @classmethod
    def create(cls, database: Database, backups: BackupService) -> "Operations":
        return cls(maintenance=MaintenanceMode(database), backups=backups)


def get_operations(request: Request) -> Operations:
    operations: Operations = request.app.state.ops
    return operations


def get_maintenance(request: Request) -> MaintenanceMode:
    return get_operations(request).maintenance
