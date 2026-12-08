"""Periodic deletion of data the platform no longer needs, including personal data in sessions."""

from collections.abc import Callable
from datetime import datetime, timedelta

from app.platform.auth.repository import AuthRepository
from app.platform.auth.throttle import STALE_THROTTLE_AGE
from app.platform.database import Database, utcnow
from app.platform.logging import get_logger
from app.platform.ops.constants import FINISHED_SESSION_DAYS, OLD_LINK_DAYS, OpsLogEvents


def clean_up(
    database: Database, session_idle_minutes: int, clock: Callable[[], datetime] = utcnow
) -> dict[str, int]:
    now = clock()
    grace = timedelta(days=FINISHED_SESSION_DAYS)
    with database.session_factory() as session:
        repo = AuthRepository(session)
        removed = {
            "sessions": repo.purge_finished_sessions(
                before=now - grace,
                idle_before=now - timedelta(minutes=session_idle_minutes) - grace,
            ),
            "password_links": repo.purge_old_links(now - timedelta(days=OLD_LINK_DAYS)),
        }
        repo.purge_stale_throttles(now - STALE_THROTTLE_AGE)
        repo.commit()
    if any(removed.values()):
        get_logger().info(OpsLogEvents.CLEANUP_DONE, **removed)
    return removed
