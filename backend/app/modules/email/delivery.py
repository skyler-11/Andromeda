"""Background delivery of queued email with retries and back-off.

Delivery is at-least-once: if the process stops after the server accepted a message but before
the outbox row was updated, that message can be sent again after the claim expires.
"""

import asyncio
import threading
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta

from fastapi import FastAPI
from sqlalchemy import ColumnElement, and_, or_, select, update

from app.modules.email.constants import (
    BATCH_SIZE,
    DELIVERY_LEASE_MINUTES,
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


def _due(now: datetime) -> ColumnElement[bool]:
    return and_(
        OutboxEmail.status == OutboxStatus.PENDING,
        OutboxEmail.next_attempt_at <= now,
        or_(OutboxEmail.lease_until.is_(None), OutboxEmail.lease_until <= now),
    )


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
            .where(_due(clock()))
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
    now = clock()
    lease = now + timedelta(minutes=DELIVERY_LEASE_MINUTES)
    # Commit the conditional claim before SMTP so no database lock spans network I/O.
    with database.session_factory.begin() as session:
        claim = session.connection().execute(
            update(OutboxEmail)
            .where(OutboxEmail.id == email_id, _due(now))
            .values(lease_until=lease, attempts=OutboxEmail.attempts + 1)
        )
        if claim.rowcount != 1:
            return False
        email = session.get_one(OutboxEmail, email_id)
    try:
        transport.send(email)
    except Exception as exc:
        email.last_error = f"{type(exc).__name__}: {exc}"[:ERROR_MAX_LENGTH]
        if email.attempts >= max_attempts:
            email.status = OutboxStatus.FAILED
        else:
            email.next_attempt_at = clock() + retry_delay(email.attempts)
    else:
        email.status = OutboxStatus.SENT
        email.sent_at = clock()
        email.last_error = None

    # A new claim after expiry always has a later deadline. Never overwrite its outcome.
    with database.session_factory.begin() as session:
        finished = session.connection().execute(
            update(OutboxEmail)
            .where(OutboxEmail.id == email_id, OutboxEmail.lease_until == lease)
            .values(
                status=email.status,
                sent_at=email.sent_at,
                last_error=email.last_error,
                next_attempt_at=email.next_attempt_at,
                lease_until=None,
            )
        )
        if finished.rowcount != 1:
            log.warning(EmailLogEvents.LEASE_LOST, email_id=email_id)
            return False
    if email.status == OutboxStatus.SENT:
        log.info(EmailLogEvents.SENT, email_id=email.id)
        return True
    if email.status == OutboxStatus.FAILED:
        log.warning(EmailLogEvents.GAVE_UP, email_id=email.id, attempts=email.attempts)
    else:
        log.info(EmailLogEvents.ATTEMPT_FAILED, email_id=email.id, attempts=email.attempts)
    return False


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
