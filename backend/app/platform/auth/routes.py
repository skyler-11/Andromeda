"""Authentication endpoints under /auth."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request, Response

from app.platform.auth.constants import CSRF_HEADER, AuthMessages
from app.platform.auth.cookies import clear_session_cookies, set_session_cookies
from app.platform.auth.dependencies import (
    authenticated_principal,
    get_auth_service,
    get_password_links,
)
from app.platform.auth.password_links import PasswordLinks
from app.platform.auth.rate_limits import client_ip, enforce, limit_by_client
from app.platform.auth.schemas import (
    ChangePasswordRequest,
    CompletePasswordLinkRequest,
    CurrentUser,
    LoginRequest,
    PasswordLinkInfo,
    PasswordLinkRequest,
)
from app.platform.auth.service import AuthService, Principal, normalize_username
from app.platform.rate_limit import network_of
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/auth", tags=["auth"])

Service = Annotated[AuthService, Depends(get_auth_service)]
SignedIn = Annotated[Principal, Depends(authenticated_principal)]
Links = Annotated[PasswordLinks, Depends(get_password_links)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


@router.post(
    "/login",
    responses=_errors(401, 423, 429),
    dependencies=[Depends(limit_by_client("login_client"))],
)
def login(
    body: LoginRequest, request: Request, response: Response, service: Service
) -> SuccessEnvelope[CurrentUser]:
    # Per name and network: limiting a name globally would let anyone block its owner.
    network = network_of(client_ip(request))
    key = f"login_user:{normalize_username(body.username)[:150]}|{network}"
    enforce(request, "login_user", key)
    principal, tokens = service.login(body.username, body.password, client_ip(request))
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
    responses=_errors(400, 429),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def inspect_password_link(
    body: PasswordLinkRequest, links: Links
) -> SuccessEnvelope[PasswordLinkInfo]:
    user = links.inspect(body.token)
    info = PasswordLinkInfo(username=user.username, display_name=user.display_name)
    return success(info, AuthMessages.PASSWORD_LINK_VALID)


@router.post(
    "/password-link/complete",
    responses=_errors(400, 429),
    dependencies=[Depends(limit_by_client("sensitive"))],
)
def complete_password_link(
    body: CompletePasswordLinkRequest, links: Links
) -> SuccessEnvelope[None]:
    links.complete(body.token, body.new_password)
    return success(None, AuthMessages.PASSWORD_SET)
