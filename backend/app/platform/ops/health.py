"""Dependency health: each outside system is checked on its own, with a timeout.

Checks run in a small dedicated thread pool (a bulkhead), so a slow mail server cannot use up the
threads that serve requests. Results are cached by the monitor job and shown on System Health;
the page never waits on a slow dependency. `critical` dependencies make the app degraded when
down (the database); optional ones are informational (a mail relay).
"""

import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout
from dataclasses import dataclass
from datetime import datetime

from app.platform.database import utcnow

CHECK_WORKERS = 2


@dataclass(frozen=True)
class HealthCheck:
    name: str
    # Raises when the dependency is unhealthy; its return value is ignored.
    check: Callable[[], object]
    critical: bool = False
    timeout_seconds: float = 5.0
    # Minimum time between checks, so a mail server is not contacted every few seconds.
    interval_seconds: int = 30


@dataclass(frozen=True)
class HealthResult:
    name: str
    critical: bool
    up: bool
    latency_ms: float | None
    checked_at: datetime
    # The exception type only; details go to the log.
    error: str | None


class HealthChecks:
    def __init__(self) -> None:
        self._checks: dict[str, HealthCheck] = {}
        self._results: dict[str, HealthResult] = {}
        self._checked: dict[str, float] = {}
        self._lock = threading.Lock()
        self._pool = ThreadPoolExecutor(max_workers=CHECK_WORKERS, thread_name_prefix="health")

    def add(self, check: HealthCheck) -> None:
        with self._lock:
            self._checks[check.name] = check

    def run_due(self, force: bool = False) -> list[HealthResult]:
        """Run checks whose interval has passed (all with `force`) and return every result."""
        now = time.monotonic()
        with self._lock:
            due = [
                c
                for c in self._checks.values()
                if force or now - self._checked.get(c.name, -1e9) >= c.interval_seconds
            ]
        for check in due:
            result = self._run(check)
            with self._lock:
                self._results[check.name] = result
                self._checked[check.name] = now
        return self.results()

    def results(self) -> list[HealthResult]:
        with self._lock:
            return sorted(self._results.values(), key=lambda r: (not r.critical, r.name))

    def _run(self, check: HealthCheck) -> HealthResult:
        started = time.perf_counter()
        future = self._pool.submit(check.check)
        error: str | None = None
        try:
            future.result(timeout=check.timeout_seconds)
        except FutureTimeout:
            error = "Timeout"
        except Exception as exc:
            error = type(exc).__name__
        latency = round((time.perf_counter() - started) * 1000, 1)
        return HealthResult(
            name=check.name,
            critical=check.critical,
            up=error is None,
            latency_ms=latency if error is None else None,
            checked_at=utcnow(),
            error=error,
        )

    def close(self) -> None:
        self._pool.shutdown(wait=False, cancel_futures=True)
