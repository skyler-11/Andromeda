"""Response and request shapes for metrics, dependency health, alerts and Web Vitals."""

from datetime import UTC, datetime
from typing import Literal

from pydantic import Field

from app.platform.ops.alert_models import OpsAlert
from app.platform.ops.health import HealthResult
from app.platform.ops.history import RuntimeSample, Signals, TrafficPoint
from app.platform.ops.runtime import RuntimeSnapshot
from app.platform.ops.vitals import VitalStats
from app.platform.responses import ApiModel


class SignalsOut(ApiModel):
    window_minutes: int
    requests: int
    requests_per_minute: float
    errors: int
    # 0..1
    error_rate: float
    p50_ms: float | None
    p95_ms: float | None
    # 0..1; None without traffic.
    apdex: float | None

    @classmethod
    def of(cls, s: Signals) -> "SignalsOut":
        return cls(
            window_minutes=s.window_minutes,
            requests=s.requests,
            requests_per_minute=s.requests_per_minute,
            errors=s.errors,
            error_rate=s.error_rate,
            p50_ms=s.p50_ms,
            p95_ms=s.p95_ms,
            apdex=s.apdex,
        )


class TrafficPointOut(ApiModel):
    at: datetime
    requests: int
    errors: int
    p50_ms: float | None
    p95_ms: float | None
    apdex: float | None

    @classmethod
    def of(cls, p: TrafficPoint) -> "TrafficPointOut":
        return cls(
            at=datetime.fromtimestamp(p.minute, UTC),
            requests=p.requests,
            errors=p.errors,
            p50_ms=p.p50_ms,
            p95_ms=p.p95_ms,
            apdex=p.apdex,
        )


class RuntimePointOut(ApiModel):
    at: datetime
    memory_mb: float
    cpu_percent: float
    db_pool_in_use: int | None
    in_flight: int | None

    @classmethod
    def of(cls, s: RuntimeSample) -> "RuntimePointOut":
        return cls(
            at=datetime.fromtimestamp(s.at, UTC),
            memory_mb=s.memory_mb,
            cpu_percent=s.cpu_percent,
            db_pool_in_use=s.db_pool_in_use,
            in_flight=s.in_flight,
        )


class PoolOut(ApiModel):
    size: int | None
    in_use: int | None
    overflow: int | None
    capacity: int | None


class RuntimeOut(ApiModel):
    pid: int
    python_version: str
    memory_mb: float
    memory_percent: float
    cpu_percent: float
    system_cpu_percent: float
    system_memory_percent: float
    threads: int
    gc_collections: list[int]
    db_pool: PoolOut
    worker_threads_in_use: int | None
    worker_threads_limit: int | None

    @classmethod
    def of(cls, r: RuntimeSnapshot) -> "RuntimeOut":
        pool = r.db_pool
        return cls(
            pid=r.pid,
            python_version=r.python_version,
            memory_mb=r.memory_mb,
            memory_percent=r.memory_percent,
            cpu_percent=r.cpu_percent,
            system_cpu_percent=r.system_cpu_percent,
            system_memory_percent=r.system_memory_percent,
            threads=r.threads,
            gc_collections=list(r.gc_collections),
            db_pool=PoolOut(
                size=pool.size, in_use=pool.in_use, overflow=pool.overflow, capacity=pool.capacity
            ),
            worker_threads_in_use=r.worker_threads_in_use,
            worker_threads_limit=r.worker_threads_limit,
        )


class DependencyOut(ApiModel):
    name: str
    critical: bool
    up: bool
    latency_ms: float | None
    checked_at: datetime
    error: str | None

    @classmethod
    def of(cls, h: HealthResult) -> "DependencyOut":
        return cls(
            name=h.name,
            critical=h.critical,
            up=h.up,
            latency_ms=h.latency_ms,
            checked_at=h.checked_at,
            error=h.error,
        )


class VitalOut(ApiModel):
    # A route pattern such as /requests/:id.
    page: str
    name: str
    count: int
    p75: float
    rating: Literal["good", "needs-improvement", "poor"]

    @classmethod
    def of(cls, v: VitalStats) -> "VitalOut":
        return cls(page=v.page, name=v.name, count=v.count, p75=v.p75, rating=v.rating)


class MetricsOut(ApiModel):
    # The last 5 and 60 minutes, without monitoring pages' own requests.
    recent: SignalsOut
    hour: SignalsOut
    in_flight: int
    apdex_threshold_ms: int
    # One point per minute, oldest first.
    traffic: list[TrafficPointOut]
    runtime: RuntimeOut
    # One point per monitor run (every APP_MONITOR_INTERVAL_SECONDS), oldest first.
    runtime_history: list[RuntimePointOut]
    dependencies: list[DependencyOut]
    vitals: list[VitalOut]
    open_alerts: int


class AlertOut(ApiModel):
    id: int
    rule: str
    subject: str
    severity: Literal["warning", "critical"]
    status: Literal["open", "resolved"]
    message: str
    value: str | None
    opened_at: datetime
    last_seen_at: datetime
    resolved_at: datetime | None
    acknowledged_at: datetime | None
    acknowledged_by: str | None

    @classmethod
    def of(cls, a: OpsAlert) -> "AlertOut":
        return cls(
            id=a.id,
            rule=a.rule,
            subject=a.subject,
            severity="critical" if a.severity == "critical" else "warning",
            status="open" if a.status == "open" else "resolved",
            message=a.message,
            value=a.value,
            opened_at=a.opened_at,
            last_seen_at=a.last_seen_at,
            resolved_at=a.resolved_at,
            acknowledged_at=a.acknowledged_at,
            acknowledged_by=a.acknowledged_by,
        )


class AlertPage(ApiModel):
    items: list[AlertOut]
    page: int
    page_size: int
    total: int
    total_pages: int
    # Recipients of alert emails; empty when none are configured.
    notify: list[str]


class VitalReport(ApiModel):
    name: Literal["LCP", "INP", "CLS", "FCP", "TTFB"]
    value: float = Field(ge=0, le=600_000)
    # The page as a route pattern (/requests/:id) or path; query and fragment are removed.
    page: str = Field(max_length=200)


class VitalsBatch(ApiModel):
    items: list[VitalReport] = Field(min_length=1, max_length=20)
