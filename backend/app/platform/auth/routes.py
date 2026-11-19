"""Authentication endpoints under /auth."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request, Response

from app.platform.auth.constants import CSRF_HEADER, AuthMessages
from app.platform.auth.cookies import clear_session_cookies, set_session_cookies
from app.platform.auth.dependencies import authenticated_principal, get_auth_service
from app.platform.auth.schemas import ChangePasswordRequest, CurrentUser, LoginRequest
from app.platform.auth.service import AuthService, Principal
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/auth", tags=["auth"])

Service = Annotated[AuthService, Depends(get_auth_service)]
SignedIn = Annotated[Principal, Depends(authenticated_principal)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


@router.post("/login", responses=_errors(401, 423))
def login(body: LoginRequest, response: Response, service: Service) -> SuccessEnvelope[CurrentUser]:
    principal, tokens = service.login(body.username, body.password)
    set_session_cookies(response, service.runtime, tokens)
    return success(CurrentUser.of(principal), AuthMessages.LOGGED_IN)


@router.post("/refresh", responses=_errors(401, 403))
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


@router.post("/password", responses=_errors(400, 401, 403))
def change_password(
    body: ChangePasswordRequest, principal: SignedIn, service: Service
) -> SuccessEnvelope[CurrentUser]:
    updated = service.change_password(principal, body.current_password, body.new_password)
    return success(CurrentUser.of(updated), AuthMessages.PASSWORD_CHANGED)
