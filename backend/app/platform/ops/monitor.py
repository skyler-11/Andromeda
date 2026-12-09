"""The monitor job: sample the runtime, run due health checks and apply the alert rules."""

import time

from fastapi import FastAPI

from app.platform.database import utcnow
from app.platform.ops.alert_rules import Readings, Thresholds, evaluate
from app.platform.ops.constants import JOB_MONITOR, SIGNAL_WINDOW_MINUTES
from app.platform.ops.history import RuntimeSample
from app.platform.ops.state import Operations


def monitor_once(app: FastAPI) -> None:
    ops: Operations = app.state.ops
    settings = app.state.settings
    runtime = ops.runtime.snapshot(app.state.database.engine)
    ops.last_runtime = runtime
    ops.history.add_runtime(
        RuntimeSample(
            at=time.time(),
            memory_mb=runtime.memory_mb,
            cpu_percent=runtime.cpu_percent,
            db_pool_in_use=runtime.db_pool.in_use,
            in_flight=ops.history.in_flight,
        )
    )
    health = ops.health.run_due()
    latest_auto = next((b for b in ops.backups.list() if b.kind == "auto"), None)
    readings = Readings(
        now=utcnow(),
        signals=ops.history.signals(SIGNAL_WINDOW_MINUTES),
        runtime=runtime,
        health=health,
        # The monitor itself is excluded: it would report on its own run.
        jobs=[job for job in ops.jobs.snapshot() if job.name != JOB_MONITOR],
        backups_available=ops.backups.available,
        latest_backup_at=latest_auto.created_at if latest_auto else None,
    )
    limits = Thresholds(
        slow_request_ms=settings.slow_request_ms,
        memory_mb=settings.alert_memory_mb,
        backup_interval_hours=settings.backup_interval_hours,
    )
    ops.alerts.apply(evaluate(readings, limits), readings.now)
