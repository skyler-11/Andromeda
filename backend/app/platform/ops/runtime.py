"""A snapshot of the process: memory, CPU, threads, garbage collection and connection pools."""

import gc
import os
import platform
import threading
from dataclasses import dataclass

import psutil
from sqlalchemy import Engine


@dataclass(frozen=True)
class PoolStatus:
    # None where the pool type does not report it (e.g. SQLite in-memory).
    size: int | None
    in_use: int | None
    overflow: int | None
    capacity: int | None


@dataclass(frozen=True)
class RuntimeSnapshot:
    pid: int
    python_version: str
    memory_mb: float
    memory_percent: float
    cpu_percent: float
    system_cpu_percent: float
    system_memory_percent: float
    threads: int
    gc_collections: tuple[int, int, int]
    db_pool: PoolStatus
    # Worker threads that run sync routes and blocking work (AnyIO's default limiter).
    worker_threads_in_use: int | None
    worker_threads_limit: int | None


def pool_status(engine: Engine) -> PoolStatus:
    pool = engine.pool
    size = _call(pool, "size")
    in_use = _call(pool, "checkedout")
    overflow = _call(pool, "overflow")
    max_overflow = getattr(pool, "_max_overflow", None)
    capacity = None
    if isinstance(size, int) and isinstance(max_overflow, int) and max_overflow >= 0:
        capacity = size + max_overflow
    return PoolStatus(size, in_use, overflow if isinstance(overflow, int) else None, capacity)


def _call(target: object, name: str) -> int | None:
    method = getattr(target, name, None)
    if not callable(method):
        return None
    try:
        value = method()
    except Exception:
        return None
    return value if isinstance(value, int) else None


class RuntimeProbe:
    """Keeps one psutil handle, so CPU percentages measure the time since the previous call."""

    def __init__(self) -> None:
        self._process = psutil.Process(os.getpid())
        self._lock = threading.Lock()
        with self._lock:
            self._process.cpu_percent(None)
            psutil.cpu_percent(None)

    def snapshot(
        self, engine: Engine, worker_threads: tuple[int, int] | None = None
    ) -> RuntimeSnapshot:
        with self._lock:
            memory = self._process.memory_info().rss / (1024 * 1024)
            memory_percent = self._process.memory_percent()
            cpu = self._process.cpu_percent(None)
            system_cpu = psutil.cpu_percent(None)
        stats = gc.get_stats()
        return RuntimeSnapshot(
            pid=self._process.pid,
            python_version=platform.python_version(),
            memory_mb=round(memory, 1),
            memory_percent=round(memory_percent, 1),
            cpu_percent=round(cpu, 1),
            system_cpu_percent=round(system_cpu, 1),
            system_memory_percent=round(psutil.virtual_memory().percent, 1),
            threads=threading.active_count(),
            gc_collections=(
                stats[0]["collections"],
                stats[1]["collections"],
                stats[2]["collections"],
            ),
            db_pool=pool_status(engine),
            worker_threads_in_use=worker_threads[0] if worker_threads else None,
            worker_threads_limit=worker_threads[1] if worker_threads else None,
        )
