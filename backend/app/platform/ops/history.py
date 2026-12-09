"""Short-term history for the golden signals: the last hour of traffic, per minute, in memory.

Each API request lands in its minute's bucket (count, 5xx errors, durations, Apdex counts).
Monitoring pages poll often, so their own requests are left out (`excluded`), as are long-lived
streams; otherwise watching the app would change what is being watched. Runtime samples (memory,
CPU, pools) are added by the monitor job. Everything resets on restart, which suits the single
worker; long-term trends belong in an external monitoring system.
"""

import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, field

HISTORY_MINUTES = 60
# Enough for a stable 95th percentile without unbounded memory on busy minutes.
DURATIONS_PER_MINUTE = 2000
RUNTIME_SAMPLES = 240  # 60 minutes at the monitor's 15-second default


@dataclass
class _Minute:
    minute: int
    requests: int = 0
    errors: int = 0
    satisfied: int = 0
    tolerating: int = 0
    durations: list[float] = field(default_factory=list)


@dataclass(frozen=True)
class TrafficPoint:
    minute: int  # Unix time of the minute's start
    requests: int
    errors: int
    p50_ms: float | None
    p95_ms: float | None
    apdex: float | None


@dataclass(frozen=True)
class Signals:
    """Golden signals over a window."""

    window_minutes: int
    requests: int
    requests_per_minute: float
    errors: int
    error_rate: float  # 0..1
    p50_ms: float | None
    p95_ms: float | None
    apdex: float | None


@dataclass(frozen=True)
class RuntimeSample:
    at: float
    memory_mb: float
    cpu_percent: float
    db_pool_in_use: int | None
    in_flight: int


def _percentile(ordered: list[float], fraction: float) -> float | None:
    if not ordered:
        return None
    index = min(len(ordered) - 1, max(0, round(fraction * (len(ordered) - 1))))
    return round(ordered[index], 1)


def _apdex(satisfied: int, tolerating: int, total: int) -> float | None:
    return None if total == 0 else round((satisfied + tolerating / 2) / total, 3)


class TrafficHistory:
    def __init__(self, apdex_threshold_ms: int, now: Callable[[], float] = time.time) -> None:
        self.threshold = apdex_threshold_ms
        self._time = now
        self._lock = threading.Lock()
        self._minutes: deque[_Minute] = deque(maxlen=HISTORY_MINUTES)
        self._in_flight = 0
        self._runtime: deque[RuntimeSample] = deque(maxlen=RUNTIME_SAMPLES)

    def started(self) -> None:
        with self._lock:
            self._in_flight += 1

    def finished(self, status: int, duration_ms: float) -> None:
        minute = int(self._time() // 60 * 60)
        with self._lock:
            self._in_flight = max(0, self._in_flight - 1)
            bucket = self._bucket(minute)
            bucket.requests += 1
            if status >= 500:
                bucket.errors += 1
            elif duration_ms <= self.threshold:
                bucket.satisfied += 1
            elif duration_ms <= 4 * self.threshold:
                bucket.tolerating += 1
            if len(bucket.durations) < DURATIONS_PER_MINUTE:
                bucket.durations.append(duration_ms)

    def _bucket(self, minute: int) -> _Minute:
        if not self._minutes or self._minutes[-1].minute != minute:
            self._minutes.append(_Minute(minute))
        return self._minutes[-1]

    @property
    def in_flight(self) -> int:
        with self._lock:
            return self._in_flight

    def series(self) -> list[TrafficPoint]:
        """One point per minute of the last hour, oldest first; quiet minutes are zero."""
        now = int(self._time() // 60 * 60)
        with self._lock:
            by_minute = {b.minute: b for b in self._minutes}
            points = []
            for minute in range(now - (HISTORY_MINUTES - 1) * 60, now + 1, 60):
                bucket = by_minute.get(minute)
                if bucket is None:
                    points.append(TrafficPoint(minute, 0, 0, None, None, None))
                    continue
                ordered = sorted(bucket.durations)
                points.append(
                    TrafficPoint(
                        minute,
                        bucket.requests,
                        bucket.errors,
                        _percentile(ordered, 0.5),
                        _percentile(ordered, 0.95),
                        _apdex(bucket.satisfied, bucket.tolerating, bucket.requests),
                    )
                )
        return points

    def signals(self, window_minutes: int) -> Signals:
        since = int(self._time() // 60 * 60) - (window_minutes - 1) * 60
        with self._lock:
            buckets = [b for b in self._minutes if b.minute >= since]
            requests = sum(b.requests for b in buckets)
            errors = sum(b.errors for b in buckets)
            satisfied = sum(b.satisfied for b in buckets)
            tolerating = sum(b.tolerating for b in buckets)
            ordered = sorted(d for b in buckets for d in b.durations)
        return Signals(
            window_minutes=window_minutes,
            requests=requests,
            requests_per_minute=round(requests / window_minutes, 2),
            errors=errors,
            error_rate=round(errors / requests, 4) if requests else 0.0,
            p50_ms=_percentile(ordered, 0.5),
            p95_ms=_percentile(ordered, 0.95),
            apdex=_apdex(satisfied, tolerating, requests),
        )

    def add_runtime(self, sample: RuntimeSample) -> None:
        with self._lock:
            self._runtime.append(sample)

    def runtime_series(self) -> list[RuntimeSample]:
        with self._lock:
            return list(self._runtime)
