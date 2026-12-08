"""Run blocking work every N seconds in a worker thread, reporting to the job monitor."""

import asyncio
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager, suppress
from functools import partial

from fastapi import FastAPI

from app.platform.logging import get_logger
from app.platform.modules import LifespanFactory
from app.platform.ops.jobs import JobMonitor


def periodic_lifespan(
    name: str, interval_seconds: int, work: Callable[[FastAPI], object], failure_event: str
) -> LifespanFactory:
    """The first run starts right away. Shutdown waits for a run in progress to finish."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        jobs: JobMonitor = app.state.ops.jobs
        jobs.register(name, interval_seconds)
        task = asyncio.create_task(
            _forever(jobs, name, interval_seconds, partial(work, app), failure_event)
        )
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    return lifespan


async def _forever(
    jobs: JobMonitor,
    name: str,
    interval_seconds: int,
    work: Callable[[], object],
    failure_event: str,
) -> None:
    while True:
        # Cancelling does not stop a worker thread, so a run in progress is awaited before the
        # database is disposed.
        run = asyncio.ensure_future(asyncio.to_thread(_tracked, jobs, name, work))
        try:
            await asyncio.shield(run)
        except asyncio.CancelledError:
            with suppress(Exception):
                await run
            raise
        except Exception:
            get_logger().exception(failure_event, job=name)
        await asyncio.sleep(interval_seconds)


def _tracked(jobs: JobMonitor, name: str, work: Callable[[], object]) -> None:
    with jobs.run(name):
        work()
