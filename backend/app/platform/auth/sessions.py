"""A signed-in user's own sessions: list them and sign out the ones they do not recognise."""

from datetime import timedelta

from app.platform.audit import AuditEvent
from app.platform.auth.constants import (
    AuthAuditActions,
    AuthErrorCodes,
    AuthErrorMessages,
    AuthLogEvents,
)
from app.platform.auth.models import AuthSession
from app.platform.auth.service import AuthService, Principal
from app.platform.auth.tokens import session_handle
from app.platform.errors import AppError


def active_sessions(service: AuthService, user_id: int) -> list[AuthSession]:
    now = service.runtime.clock()
    idle = timedelta(minutes=service.runtime.settings.session_idle_minutes)
    return service.repo.active_sessions(user_id, now, now - idle)


def revoke_own_session(service: AuthService, principal: Principal, handle: str) -> None:
    if handle == session_handle(principal.session_id):
        raise AppError(400, AuthErrorMessages.CURRENT_SESSION, AuthErrorCodes.CURRENT_SESSION)
    now = service.runtime.clock()
    # Only the caller's own sessions are searched, so another user's handle reads as not found.
    match = next(
        (s for s in active_sessions(service, principal.user_id) if session_handle(s.id) == handle),
        None,
    )
    if match is None or not service.repo.revoke_own_session(principal.user_id, match.id, now):
        raise AppError(404, AuthErrorMessages.SESSION_NOT_FOUND, AuthErrorCodes.SESSION_NOT_FOUND)
    _audit(service, principal, AuthAuditActions.SESSION_REVOKED, 1)
    service.repo.commit()


def revoke_other_sessions(service: AuthService, principal: Principal) -> int:
    now = service.runtime.clock()
    count = service.repo.revoke_other_sessions(principal.user_id, principal.session_id, now)
    _audit(service, principal, AuthAuditActions.OTHER_SESSIONS_REVOKED, count)
    service.repo.commit()
    return count


def _audit(service: AuthService, principal: Principal, action: str, count: int) -> None:
    event = AuditEvent(
        action=action,
        actor_id=principal.user_id,
        actor_username=principal.username,
        details={"count": count},
    )
    service.audit.record(service.repo.session, event)
    service.log.info(AuthLogEvents.SESSIONS_REVOKED, user_id=principal.user_id, count=count)
