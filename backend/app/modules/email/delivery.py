"""Background delivery of queued email with retries and back-off.

Delivery is at-least-once: if the process stops after the server accepted a message but before
the outbox row was updated, that message is sent again. The worker assumes one app process
(the default single Uvicorn worker); several processes would each send the same rows.
"""

import asyncio
import threading
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta

from fastapi import FastAPI
from sqlalchemy import select

from app.modules.email.constants import (
    BATCH_SIZE,
    ERROR_MAX_LENGTH,
    RETRY_DELAYS_MINUTES,
    EmailLogEvents,
    OutboxStatus,
)
from app.modules.email.models import OutboxEmail
from app.modules.email.transport import Transport
from app.platform.database import Database, utcnow
from app.platform.logging import get_logger
from app.platform.modules import LifespanFactory
from app.platform.ops.jobs import JobMonitor

Clock = Callable[[], datetime]
JOB_NAME = "email_delivery"


def retry_delay(attempts: int) -> timedelta:
    index = min(attempts, len(RETRY_DELAYS_MINUTES)) - 1
    return timedelta(minutes=RETRY_DELAYS_MINUTES[max(index, 0)])


def deliver_due(
    database: Database,
    transport: Transport,
    max_attempts: int,
    clock: Clock = utcnow,
    stop: threading.Event | None = None,
) -> int:
    """Send every due pending message once, stopping early when `stop` is set. Returns sent."""
    with database.session_factory() as session:
        ids = session.scalars(
            select(OutboxEmail.id)
            .where(
                OutboxEmail.status == OutboxStatus.PENDING,
                OutboxEmail.next_attempt_at <= clock(),
            )
            .order_by(OutboxEmail.next_attempt_at, OutboxEmail.id)
            .limit(BATCH_SIZE)
        ).all()
    sent = 0
    for email_id in ids:
        if stop is not None and stop.is_set():
            break
        sent += _deliver_one(database, transport, max_attempts, clock, email_id)
    return sent


def _deliver_one(
    database: Database, transport: Transport, max_attempts: int, clock: Clock, email_id: int
) -> bool:
    log = get_logger()
    # One transaction per message, so one bad message never rolls back the others.
    with database.session_factory() as session:
        email = session.get(OutboxEmail, email_id)
        if email is None or email.status != OutboxStatus.PENDING:
            return False
        email.attempts += 1
        try:
            transport.send(email)
        except Exception as exc:
            email.last_error = f"{type(exc).__name__}: {exc}"[:ERROR_MAX_LENGTH]
            if email.attempts >= max_attempts:
                email.status = OutboxStatus.FAILED
                log.warning(EmailLogEvents.GAVE_UP, email_id=email.id, attempts=email.attempts)
            else:
                email.next_attempt_at = clock() + retry_delay(email.attempts)
                log.info(EmailLogEvents.ATTEMPT_FAILED, email_id=email.id, attempts=email.attempts)
            session.commit()
            return False
        email.status = OutboxStatus.SENT
        email.sent_at = clock()
        email.last_error = None
        session.commit()
        log.info(EmailLogEvents.SENT, email_id=email.id)
        return True


def _tracked_batch(
    jobs: JobMonitor,
    database: Database,
    transport: Transport,
    max_attempts: int,
    clock: Clock,
    stop: threading.Event,
) -> int:
    # A failed message is retried later and is not a job failure; only an unexpected error is.
    with jobs.run(JOB_NAME):
        return deliver_due(database, transport, max_attempts, clock, stop)


def delivery_lifespan(
    transport: Transport, max_attempts: int, poll_seconds: int, clock: Clock = utcnow
) -> LifespanFactory:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        # Cancelling a coroutine does not stop its worker thread, so the thread checks this flag
        # between messages, and shutdown waits for the message in progress before the database
        # engine is disposed.
        stop = threading.Event()
        jobs: JobMonitor = app.state.ops.jobs
        jobs.register(JOB_NAME, poll_seconds)
        task = asyncio.create_task(
            _deliver_forever(
                app.state.database, transport, max_attempts, poll_seconds, clock, stop, jobs
            )
        )
        try:
            yield
        finally:
            stop.set()
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task

    return lifespan


async def _deliver_forever(
    database: Database,
    transport: Transport,
    max_attempts: int,
    poll_seconds: int,
    clock: Clock,
    stop: threading.Event,
    jobs: JobMonitor,
) -> None:
    log = get_logger()
    while not stop.is_set():
        # SMTP and database work block, so they run off the event loop.
        batch = asyncio.ensure_future(
            asyncio.to_thread(_tracked_batch, jobs, database, transport, max_attempts, clock, stop)
        )
        try:
            await asyncio.shield(batch)
        except asyncio.CancelledError:
            with suppress(Exception):
                await batch
            raise
        except Exception:
            log.exception(EmailLogEvents.WORKER_FAILED)
        await asyncio.sleep(poll_seconds)
