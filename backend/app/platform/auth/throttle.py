"""Sign-in throttling: lock checks before a password is verified, and failure counting after.

Counted per username and client network; see CONTRACT.md §7 (Lockout) and
docs/adr/security-hardening.md. The lock arithmetic is in lockout.py.
"""

from collections.abc import Callable
from datetime import datetime, timedelta

from app.platform.audit import AuditOutcome, AuditValue
from app.platform.auth import passwords
from app.platform.auth.constants import (
    AuthAuditActions,
    AuthErrorCodes,
    AuthErrorMessages,
    AuthLogEvents,
)
from app.platform.auth.lockout import lock_duration, requires_admin
from app.platform.auth.models import ADMIN_LOCK_NETWORK, User
from app.platform.auth.repository import AuthRepository
from app.platform.errors import AppError
from app.platform.logging import get_logger
from app.platform.settings import AuthSettings

# Throttle rows without a failure or lock for this long are deleted.
STALE_THROTTLE_AGE = timedelta(days=1)

AuditFn = Callable[..., None]


def locked_error(remaining: timedelta | None) -> AppError:
    """423 with Retry-After while a timed lock lasts; none when an administrator must unlock."""
    headers = None
    if remaining is not None:
        headers = {"Retry-After": str(max(1, int(remaining.total_seconds()) + 1))}
    return AppError(
        423, AuthErrorMessages.ACCOUNT_LOCKED, AuthErrorCodes.ACCOUNT_LOCKED, headers=headers
    )


class SignInThrottle:
    def __init__(self, repo: AuthRepository, settings: AuthSettings, audit: AuditFn) -> None:
        self.repo = repo
        self.settings = settings
        # AuthService._audit(action, user, outcome, **details)
        self._audit: Callable[..., None] = audit
        self.log = get_logger()

    def refuse_if_locked(self, username: str, network: str, password: str, now: datetime) -> None:
        """Both checks run before the user lookup and burn the same hashing time, so a lock
        looks identical whether or not the account exists."""
        if self.repo.throttle(username, ADMIN_LOCK_NETWORK) is not None:
            self._refuse(username, password, "locked_until_admin_unlock")
            raise locked_error(None)
        throttle = self.repo.throttle(username, network)
        if throttle is not None and throttle.locked_until and throttle.locked_until > now:
            self._refuse(username, password, "locked")
            raise locked_error(throttle.locked_until - now)

    def record_failure(self, username: str, network: str, user: User | None, now: datetime) -> None:
        """Count a failure for this name and network; lock progressively at the threshold."""
        if self.settings.lockout_threshold > 0:
            throttle_id = self.repo.throttle_for_update(username, network, now).id
            self.repo.count_failure(throttle_id, now)
            # Only one of several simultaneous failures can start the cycle.
            cycle = self.repo.start_lock_cycle(throttle_id, self.settings.lockout_threshold)
            if cycle is not None:
                self._start_lock(username, network, user, throttle_id, cycle, now)
            self.repo.purge_stale_throttles(now - STALE_THROTTLE_AGE)
        self.repo.commit()
        self.log.info(
            AuthLogEvents.LOGIN_FAILED,
            reason="wrong_password" if user else "unknown_or_inactive",
            user_id=user.id if user else None,
        )

    def _refuse(self, username: str, password: str, reason: str) -> None:
        passwords.burn_verification(password)
        self._audit(AuthAuditActions.LOGIN, None, "failure", reason=reason, username=username)
        self.repo.commit()

    def _start_lock(
        self,
        username: str,
        network: str,
        user: User | None,
        throttle_id: int,
        cycle: int,
        now: datetime,
    ) -> None:
        locked_until = now + lock_duration(self.settings, cycle)
        needs_admin = requires_admin(self.settings, cycle)
        self.repo.set_throttle_lock(throttle_id, locked_until)
        if needs_admin:
            # A per-name row, created for unknown names too, so the lock reveals nothing.
            self.repo.throttle_for_update(username, ADMIN_LOCK_NETWORK, now)
        if user is None:
            return
        self.repo.mark_user_locked(user.id, locked_until, needs_admin)
        outcome: AuditOutcome = "failure"
        details: dict[str, AuditValue] = {
            "cycle": cycle,
            "network": network,
            "requires_admin": needs_admin,
        }
        self._audit(AuthAuditActions.ACCOUNT_LOCKED, user, outcome, **details)
        self.log.warning(AuthLogEvents.ACCOUNT_LOCKED, user_id=user.id, cycle=cycle)
