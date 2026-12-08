"""Progressive lockout arithmetic, kept apart from storage so the policy is easy to test."""

from datetime import timedelta

from app.platform.settings import AuthSettings


def lock_duration(settings: AuthSettings, cycle: int) -> timedelta:
    """Cycle 1 locks for `lockout_minutes`, each later cycle doubles, capped at the maximum."""
    minutes = settings.lockout_minutes * 2 ** max(cycle - 1, 0)
    return timedelta(minutes=min(minutes, settings.lockout_max_minutes))


def requires_admin(settings: AuthSettings, cycle: int) -> bool:
    limit = settings.lockout_admin_after_cycles
    return limit > 0 and cycle >= limit
