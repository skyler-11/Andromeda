"""Status of background jobs, so the System Health screen can show whether they are working."""

import threading
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, replace
from datetime import datetime

from app.platform.database import utcnow

Clock = Callable[[], datetime]


@dataclass(frozen=True)
class JobStatus:
    name: str
    interval_seconds: int
    running: bool = False
    runs: int = 0
    failures: int = 0
    last_started_at: datetime | None = None
    last_success_at: datetime | None = None
    last_failure_at: datetime | None = None
    # Only the exception type: messages can contain addresses, paths or data.
    last_error: str | None = None


class JobMonitor:
    """Thread-safe: jobs report from worker threads while requests read the snapshot."""

    def __init__(self, clock: Clock = utcnow) -> None:
        self._clock = clock
        self._jobs: dict[str, JobStatus] = {}
        self._lock = threading.Lock()

    def register(self, name: str, interval_seconds: int) -> None:
        with self._lock:
            self._jobs.setdefault(name, JobStatus(name, interval_seconds))

    @contextmanager
    def run(self, name: str) -> Iterator[None]:
        """Wrap one run of a job; an exception is recorded and then re-raised."""
        with self._lock:
            job = self._jobs.get(name) or JobStatus(name, 0)
            self._jobs[name] = replace(job, running=True, last_started_at=self._clock())
        try:
            yield
        except Exception as exc:
            with self._lock:
                job = self._jobs[name]
                self._jobs[name] = replace(
                    job,
                    running=False,
                    runs=job.runs + 1,
                    failures=job.failures + 1,
                    last_failure_at=self._clock(),
                    last_error=type(exc).__name__,
                )
            raise
        except BaseException:
            # Cancelled at shutdown: not a failure.
            with self._lock:
                self._jobs[name] = replace(self._jobs[name], running=False)
            raise
        with self._lock:
            job = self._jobs[name]
            self._jobs[name] = replace(
                job, running=False, runs=job.runs + 1, last_success_at=self._clock()
            )

    def snapshot(self) -> list[JobStatus]:
        with self._lock:
            return sorted(self._jobs.values(), key=lambda job: job.name)
