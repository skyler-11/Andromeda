"""Authentication endpoints under /auth."""

from dataclasses import replace
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path, Request, Response

from app.platform.auth import sessions
from app.platform.auth.constants import CSRF_HEADER, AuthMessages, sessions_word
from app.platform.auth.cookies import clear_session_cookies, set_session_cookies
from app.platform.auth.dependencies import (
    authenticated_principal,
    current_user,
    get_auth_service,
    get_password_links,
    public_route_available,
)
from app.platform.auth.password_links import PasswordLinks
from app.platform.auth.preferences import UserPreferences, dump_preferences
from app.platform.auth.rate_limits import client_ip, enforce, limit_by_client
from app.platform.auth.schemas import (
    ChangePasswordRequest,
    CompletePasswordLinkRequest,
    CurrentUser,
    LoginRequest,
    PasswordLinkInfo,
    PasswordLinkRequest,
    RevokedSessions,
    SessionInfo,
)
from app.platform.auth.service import AuthService, Principal, normalize_username
from app.platform.ops.maintenance import MaintenanceMode
from app.platform.ops.state import get_maintenance
from app.platform.rate_limit import network_of
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/auth", tags=["auth"])

Service = Annotated[AuthService, Depends(get_auth_service)]
SignedIn = Annotated[Principal, Depends(authenticated_principal)]
# Signed in, password already changed, and not shut out by maintenance mode.
Signed = Annotated[Principal, Depends(current_user)]
Links = Annotated[PasswordLinks, Depends(get_password_links)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


@router.post(
    "/login",
    responses=_errors(401, 423, 429, 503),
    dependencies=[Depends(limit_by_client("login_client"))],
)
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    service: Service,
    maintenance: Annotated[MaintenanceMode, Depends(get_maintenance)],
) -> SuccessEnvelope[CurrentUser]:
    # Per name and network: limiting a name globally would let anyone block its owner.
    network = network_of(client_ip(request))
    key = f"login_user:{normalize_username(body.username)[:150]}|{network}"
    enforce(request, "login_user", key)
    principal, tokens = service.login(
        body.username,
        body.password,
        client_ip(request),
        user_agent=request.headers.get("user-agent"),
        gate=maintenance.require_available,
    )
    set_session_cookies(response, service.runtime, tokens)
    return success(CurrentUser.of(principal), AuthMessages.LOGGED_IN)


@router.post(
    "/refresh",
    responses=_errors(401, 403, 429),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def refresh(request: Request, response: Response, service: Service) -> SuccessEnvelope[CurrentUser]:
    principal, tokens = service.refresh(
        request.cookies.get(service.runtime.cookies.refresh), request.headers.get(CSRF_HEADER)
    )
    if tokens is None:
        return success(CurrentUser.of(principal), AuthMessages.ALREADY_REFRESHED)
    set_session_cookies(response, service.runtime, tokens)
    return success(CurrentUser.of(principal), AuthMessages.REFRESHED)


@router.post("/logout", responses=_errors(403))
def logout(request: Request, response: Response, service: Service) -> SuccessEnvelope[None]:
    service.logout(
        request.cookies.get(service.runtime.cookies.refresh), request.headers.get(CSRF_HEADER)
    )
    clear_session_cookies(response, service.runtime)
    return success(None, AuthMessages.LOGGED_OUT)


@router.get("/me", responses=_errors(401))
def me(principal: SignedIn) -> SuccessEnvelope[CurrentUser]:
    return success(CurrentUser.of(principal), AuthMessages.CURRENT_USER)


@router.put("/preferences", responses=_errors(401, 403))
def save_preferences(
    body: UserPreferences, principal: SignedIn, service: Service
) -> SuccessEnvelope[CurrentUser]:
    stored = dump_preferences(body)
    service.repo.set_preferences(principal.user_id, stored)
    service.repo.commit()
    updated = replace(principal, preferences=stored)
    return success(CurrentUser.of(updated), AuthMessages.PREFERENCES_SAVED)


@router.post(
    "/password",
    responses=_errors(400, 401, 403, 429),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def change_password(
    body: ChangePasswordRequest, principal: SignedIn, service: Service
) -> SuccessEnvelope[CurrentUser]:
    updated = service.change_password(principal, body.current_password, body.new_password)
    return success(CurrentUser.of(updated), AuthMessages.PASSWORD_CHANGED)


# Public: the emailed token is the credential. No session exists yet, so there is no CSRF check.
@router.post(
    "/password-link/inspect",
    responses=_errors(400, 429, 503),
    dependencies=[Depends(limit_by_client("sensitive")), Depends(public_route_available)],
)
def inspect_password_link(
    body: PasswordLinkRequest, links: Links
) -> SuccessEnvelope[PasswordLinkInfo]:
    user = links.inspect(body.token)
    info = PasswordLinkInfo(username=user.username, display_name=user.display_name)
    return success(info, AuthMessages.PASSWORD_LINK_VALID)


@router.post(
    "/password-link/complete",
    responses=_errors(400, 429, 503),
    dependencies=[Depends(limit_by_client("sensitive")), Depends(public_route_available)],
)
def complete_password_link(
    body: CompletePasswordLinkRequest, links: Links
) -> SuccessEnvelope[None]:
    links.complete(body.token, body.new_password)
    return success(None, AuthMessages.PASSWORD_SET)


@router.get("/sessions", responses=_errors(401, 403, 503))
def list_sessions(principal: Signed, service: Service) -> SuccessEnvelope[list[SessionInfo]]:
    items = [
        SessionInfo.of(s, principal.session_id)
        for s in sessions.active_sessions(service, principal.user_id)
    ]
    return success(items, AuthMessages.SESSIONS)


@router.delete(
    "/sessions/{session_id}",
    responses=_errors(400, 401, 403, 404, 429, 503),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def revoke_session(
    session_id: Annotated[str, Path(pattern=r"^[0-9a-f]{20}$")],
    principal: Signed,
    service: Service,
) -> SuccessEnvelope[None]:
    sessions.revoke_own_session(service, principal, session_id)
    return success(None, AuthMessages.SESSION_REVOKED)


@router.post(
    "/sessions/revoke-others",
    responses=_errors(401, 403, 429, 503),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def revoke_other_sessions(principal: Signed, service: Service) -> SuccessEnvelope[RevokedSessions]:
    count = sessions.revoke_other_sessions(service, principal)
    message = AuthMessages.OTHER_SESSIONS_REVOKED.format(count=count, sessions=sessions_word(count))
    return success(RevokedSessions(count=count), message)
