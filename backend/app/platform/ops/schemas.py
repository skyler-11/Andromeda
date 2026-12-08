"""Request and response schemas for the System Health, maintenance and backup endpoints."""

import re
from datetime import datetime
from typing import Literal

from pydantic import Field, field_validator

from app.platform.ops.backup import BackupInfo
from app.platform.ops.constants import MAINTENANCE_MESSAGE_MAX
from app.platform.ops.jobs import JobStatus
from app.platform.ops.maintenance import MaintenanceStatus
from app.platform.ops.metrics import ErrorRecord, RouteStats
from app.platform.responses import ApiModel

# Line breaks are allowed in the message; other control characters are not.
_CONTROL = re.compile(r"[\x00-\x09\x0b-\x1f\x7f-\x9f]")
CONTROL_CHARACTER_ERROR = "Must not contain control characters"


class MaintenanceInfo(ApiModel):
    enabled: bool
    message: str | None
    since: datetime | None

    @classmethod
    def of(cls, status: MaintenanceStatus) -> "MaintenanceInfo":
        return cls(enabled=status.enabled, message=status.message, since=status.since)


class MaintenanceAdminInfo(MaintenanceInfo):
    changed_by: str | None

    @classmethod
    def of(cls, status: MaintenanceStatus) -> "MaintenanceAdminInfo":
        return cls(
            enabled=status.enabled,
            message=status.message,
            since=status.since,
            changed_by=status.changed_by,
        )


class MaintenanceRequest(ApiModel):
    enabled: bool
    # Shown to users on the maintenance page; a default text is used when empty.
    message: str | None = Field(default=None, max_length=MAINTENANCE_MESSAGE_MAX)

    @field_validator("message", mode="after")
    @classmethod
    def clean_message(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if _CONTROL.search(value):
            raise ValueError(CONTROL_CHARACTER_ERROR)
        return value.strip() or None


class AppInfo(ApiModel):
    name: str
    version: str
    platform_version: str
    environment: str
    python_version: str
    started_at: datetime
    uptime_seconds: int


class DatabaseInfo(ApiModel):
    dialect: str
    up: bool
    latency_ms: float | None


class JobInfo(ApiModel):
    name: str
    interval_seconds: int
    running: bool
    runs: int
    failures: int
    last_started_at: datetime | None
    last_success_at: datetime | None
    last_failure_at: datetime | None
    # Exception type only, e.g. "SMTPConnectError"; details are in the server log.
    last_error: str | None

    @classmethod
    def of(cls, job: JobStatus) -> "JobInfo":
        return cls(
            name=job.name,
            interval_seconds=job.interval_seconds,
            running=job.running,
            runs=job.runs,
            failures=job.failures,
            last_started_at=job.last_started_at,
            last_success_at=job.last_success_at,
            last_failure_at=job.last_failure_at,
            last_error=job.last_error,
        )


class RouteMetric(ApiModel):
    method: str
    # The route template, e.g. /api/v1/admin/users/{user_id}.
    route: str
    count: int
    server_errors: int
    p50_ms: float
    p95_ms: float
    p99_ms: float
    max_ms: float

    @classmethod
    def of(cls, stats: RouteStats) -> "RouteMetric":
        return cls(
            method=stats.method,
            route=stats.route,
            count=stats.count,
            server_errors=stats.server_errors,
            p50_ms=stats.p50_ms,
            p95_ms=stats.p95_ms,
            p99_ms=stats.p99_ms,
            max_ms=stats.max_ms,
        )


class RecentError(ApiModel):
    at: datetime
    # Search the server log for this ID to see the full error.
    request_id: str | None
    method: str
    route: str
    error: str

    @classmethod
    def of(cls, record: ErrorRecord) -> "RecentError":
        return cls(
            at=record.at,
            request_id=record.request_id,
            method=record.method,
            route=record.route,
            error=record.error,
        )


class BackupItem(ApiModel):
    name: str
    kind: Literal["auto", "manual", "pre-restore", "deploy"]
    created_at: datetime
    size_bytes: int

    @classmethod
    def of(cls, info: BackupInfo) -> "BackupItem":
        return cls(
            name=info.name, kind=info.kind, created_at=info.created_at, size_bytes=info.size_bytes
        )


class BackupList(ApiModel):
    # False when the database is not a SQLite file or APP_BACKUP_ENABLED is false.
    available: bool
    interval_hours: int
    keep: int
    items: list[BackupItem]


class SystemStatus(ApiModel):
    app: AppInfo
    database: DatabaseInfo
    modules: list[str]
    maintenance: MaintenanceAdminInfo
    jobs: list[JobInfo]
    # Since the last restart, busiest first.
    routes: list[RouteMetric]
    # Unhandled errors since the last restart, newest first (at most 50).
    recent_errors: list[RecentError]
    backups_available: bool
    latest_backup: BackupItem | None
