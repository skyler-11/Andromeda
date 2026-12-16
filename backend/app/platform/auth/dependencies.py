"""FastAPI dependencies for authentication, CSRF and role checks.

They are synchronous so the per-request session lookup runs in the threadpool. CSRF is enforced
here for unsafe methods, so every state-changing route must depend on one of these.
"""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.platform.audit import AuditRecorder, get_audit_recorder
from app.platform.auth.constants import CSRF_HEADER, UNSAFE_METHODS, AuthErrorCodes
from app.platform.auth.constants import AuthErrorMessages as Msg
from app.platform.auth.models import ROLE_RANK, Role
from app.platform.auth.password_links import PasswordLinks
from app.platform.auth.repository import AuthRepository
from app.platform.auth.service import AuthRuntime, AuthService, Principal
from app.platform.database import get_session
from app.platform.email import EmailSender, get_email_sender
from app.platform.errors import AppError
from app.platform.ops.metrics import USER_ID_STATE
from app.platform.ops.state import get_maintenance
from app.platform.request_context import set_request_user


def get_auth_runtime(request: Request) -> AuthRuntime:
    runtime: AuthRuntime = request.app.state.auth
    return runtime


def get_auth_service(
    session: Annotated[Session, Depends(get_session)],
    runtime: Annotated[AuthRuntime, Depends(get_auth_runtime)],
    audit: Annotated[AuditRecorder, Depends(get_audit_recorder)],
) -> AuthService:
    return AuthService(AuthRepository(session), runtime, audit)


def get_password_links(
    request: Request,
    service: Annotated[AuthService, Depends(get_auth_service)],
    email: Annotated[EmailSender, Depends(get_email_sender)],
) -> PasswordLinks:
    settings = request.app.state.settings
    return PasswordLinks(
        service.repo, service.runtime, service.audit, email, settings.name, settings.public_url
    )


def authenticated_principal(
    request: Request, service: Annotated[AuthService, Depends(get_auth_service)]
) -> Principal:
    """Any signed-in user, including one who still has to change their password."""
    principal = service.authenticate(request.cookies.get(service.runtime.cookies.access))
    # For the request's access log line (scope state outlives this threadpool call).
    setattr(request.state, USER_ID_STATE, principal.user_id)
    set_request_user(principal.user_id, principal.username)
    if request.method in UNSAFE_METHODS:
        service.verify_csrf(principal.session_id, request.headers.get(CSRF_HEADER))
    return principal


def current_user(
    request: Request,
    principal: Annotated[Principal, Depends(authenticated_principal)],
) -> Principal:
    if principal.must_change_password:
        raise AppError(403, Msg.PASSWORD_CHANGE_REQUIRED, AuthErrorCodes.PASSWORD_CHANGE_REQUIRED)
    # Every app route depends on this, so maintenance mode applies to modules and features too.
    get_maintenance(request).require_available(principal.role)
    return principal


def public_route_available(request: Request) -> None:
    """For public routes that change data: closed to everyone during maintenance."""
    get_maintenance(request).require_available(None)


def require_role(minimum: Role) -> Callable[[Principal], Principal]:
    """Roles are ranked: SUPER_ADMIN includes ADMIN, which includes USER."""

    def dependency(user: Annotated[Principal, Depends(current_user)]) -> Principal:
        if ROLE_RANK[user.role] < ROLE_RANK[minimum]:
            raise AppError(403, Msg.FORBIDDEN, AuthErrorCodes.FORBIDDEN)
        return user

    return dependency


CurrentUser = Annotated[Principal, Depends(current_user)]
