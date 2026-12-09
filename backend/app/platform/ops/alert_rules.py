"""Alert rules: what counts as a problem, evaluated from the monitor's latest readings.

Rules are deliberately few and conservative, to avoid alert fatigue. Each returns findings; the
alert service turns them into open, updated or resolved alerts.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from app.platform.ops.constants import AlertText
from app.platform.ops.health import HealthResult
from app.platform.ops.history import Signals
from app.platform.ops.jobs import JobStatus
from app.platform.ops.runtime import RuntimeSnapshot

Severity = Literal["warning", "critical"]
# Too few requests make rates meaningless.
MIN_REQUESTS = 20
ERROR_RATE_WARNING = 0.01
ERROR_RATE_CRITICAL = 0.05
APDEX_WARNING = 0.85
APDEX_CRITICAL = 0.70
POOL_WARNING = 0.8


@dataclass(frozen=True)
class Thresholds:
    slow_request_ms: int
    memory_mb: int
    backup_interval_hours: int


@dataclass(frozen=True)
class Readings:
    now: datetime
    signals: Signals
    runtime: RuntimeSnapshot
    health: list[HealthResult]
    jobs: list[JobStatus]
    backups_available: bool
    latest_backup_at: datetime | None


@dataclass(frozen=True)
class Finding:
    rule: str
    severity: Severity
    message: str
    value: str
    subject: str = ""


def _pick(
    value: float, warning: float, critical: float, higher_is_worse: bool = True
) -> Severity | None:
    if higher_is_worse:
        if value >= critical:
            return "critical"
        return "warning" if value >= warning else None
    if value <= critical:
        return "critical"
    return "warning" if value <= warning else None


def evaluate(readings: Readings, limits: Thresholds) -> list[Finding]:
    findings: list[Finding] = []
    signals = readings.signals
    if signals.requests >= MIN_REQUESTS:
        level = _pick(signals.error_rate, ERROR_RATE_WARNING, ERROR_RATE_CRITICAL)
        if level:
            findings.append(
                Finding(
                    "error_rate",
                    level,
                    AlertText.ERROR_RATE.format(
                        rate=signals.error_rate, minutes=signals.window_minutes
                    ),
                    f"{signals.error_rate:.2%}",
                )
            )
        if signals.p95_ms is not None:
            level = _pick(signals.p95_ms, limits.slow_request_ms, 3 * limits.slow_request_ms)
            if level:
                findings.append(
                    Finding(
                        "latency",
                        level,
                        AlertText.LATENCY.format(p95=signals.p95_ms, limit=limits.slow_request_ms),
                        f"{signals.p95_ms:.0f} ms",
                    )
                )
        if signals.apdex is not None:
            level = _pick(signals.apdex, APDEX_WARNING, APDEX_CRITICAL, higher_is_worse=False)
            if level:
                findings.append(
                    Finding(
                        "apdex",
                        level,
                        AlertText.APDEX.format(apdex=signals.apdex),
                        f"{signals.apdex:.2f}",
                    )
                )
    runtime = readings.runtime
    level = _pick(runtime.memory_mb, limits.memory_mb, 1.5 * limits.memory_mb)
    if level:
        findings.append(
            Finding(
                "memory",
                level,
                AlertText.MEMORY.format(used=runtime.memory_mb, limit=limits.memory_mb),
                f"{runtime.memory_mb:.0f} MB",
            )
        )
    pool = runtime.db_pool
    if pool.capacity and pool.in_use is not None:
        usage = pool.in_use / pool.capacity
        level = _pick(usage, POOL_WARNING, 1.0)
        if level:
            findings.append(
                Finding(
                    "db_pool",
                    level,
                    AlertText.DB_POOL.format(in_use=pool.in_use, capacity=pool.capacity),
                    f"{usage:.0%}",
                )
            )
    for result in readings.health:
        if not result.up:
            findings.append(
                Finding(
                    "dependency",
                    "critical" if result.critical else "warning",
                    AlertText.DEPENDENCY.format(name=result.name, error=result.error),
                    result.error or "down",
                    subject=result.name,
                )
            )
    for job in readings.jobs:
        failing = job.last_failure_at is not None and (
            job.last_success_at is None or job.last_failure_at > job.last_success_at
        )
        if failing:
            findings.append(
                Finding(
                    "job_failing",
                    "warning",
                    AlertText.JOB_FAILING.format(name=job.name, error=job.last_error),
                    job.last_error or "failed",
                    subject=job.name,
                )
            )
    if readings.backups_available:
        limit = timedelta(hours=2 * limits.backup_interval_hours)
        latest = readings.latest_backup_at
        if latest is None or readings.now - latest > limit:
            findings.append(
                Finding(
                    "backup_stale",
                    "warning",
                    AlertText.BACKUP_STALE.format(hours=2 * limits.backup_interval_hours),
                    latest.isoformat() if latest else "none",
                )
            )
    return findings
