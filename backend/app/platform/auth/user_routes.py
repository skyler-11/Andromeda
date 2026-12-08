"""Administrative user-management endpoints."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path, Query, status

from app.platform.auth.constants import AuthMessages, sessions_word
from app.platform.auth.dependencies import get_auth_service, get_password_links, require_role
from app.platform.auth.management import UserManagementService
from app.platform.auth.models import Role
from app.platform.auth.password_links import PasswordLinks
from app.platform.auth.schemas import (
    CreateUserRequest,
    ManagedUser,
    ManagedUserPage,
    ResetPasswordRequest,
    RevokedSessions,
    SessionInfo,
    UpdateManagedUserRequest,
)
from app.platform.auth.service import AuthService, Principal
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/admin/users", tags=["user management"])

Admin = Annotated[Principal, Depends(require_role(Role.ADMIN))]
Auth = Annotated[AuthService, Depends(get_auth_service)]
Links = Annotated[PasswordLinks, Depends(get_password_links)]


def _management_service(auth: Auth, links: Links) -> UserManagementService:
    return UserManagementService(auth.repo, auth.runtime, auth.audit, links)


Management = Annotated[UserManagementService, Depends(_management_service)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


@router.get("", responses=_errors(401, 403))
def list_users(
    actor: Admin,
    service: Management,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
    search: Annotated[str | None, Query(max_length=100)] = None,
) -> SuccessEnvelope[ManagedUserPage]:
    users, total, total_pages = service.list_users(actor, page, page_size, search)
    result = ManagedUserPage(
        items=[ManagedUser.of(user) for user in users],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=total_pages,
    )
    return success(result, AuthMessages.USERS_LISTED)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    responses=_errors(400, 401, 403, 409),
)
def create_user(
    body: CreateUserRequest,
    actor: Admin,
    service: Management,
) -> SuccessEnvelope[ManagedUser]:
    user = service.create_user(actor, body)
    message = (
        AuthMessages.USER_CREATED_LINK_SENT if body.send_setup_link else AuthMessages.USER_CREATED
    )
    return success(ManagedUser.of(user), message, code=201)


@router.patch("/{user_id}", responses=_errors(401, 403, 404, 409))
def update_user(
    body: UpdateManagedUserRequest,
    user_id: Annotated[int, Path(ge=1)],
    actor: Admin,
    service: Management,
) -> SuccessEnvelope[ManagedUser]:
    user = service.update_user(actor, user_id, body)
    return success(ManagedUser.of(user), AuthMessages.USER_UPDATED)


@router.post("/{user_id}/unlock", responses=_errors(401, 403, 404))
def unlock_user(
    user_id: Annotated[int, Path(ge=1)],
    actor: Admin,
    service: Management,
) -> SuccessEnvelope[ManagedUser]:
    user = service.unlock_user(actor, user_id)
    return success(ManagedUser.of(user), AuthMessages.USER_UNLOCKED)


@router.post(
    "/{user_id}/reset-password",
    responses=_errors(400, 401, 403, 404),
)
def reset_user_password(
    body: ResetPasswordRequest,
    user_id: Annotated[int, Path(ge=1)],
    actor: Admin,
    service: Management,
) -> SuccessEnvelope[ManagedUser]:
    user = service.reset_password(actor, user_id, body.temporary_password)
    message = AuthMessages.LINK_SENT if body.send_link else AuthMessages.PASSWORD_RESET
    return success(ManagedUser.of(user), message)


@router.get("/{user_id}/sessions", responses=_errors(401, 403, 404))
def list_user_sessions(
    user_id: Annotated[int, Path(ge=1)],
    actor: Admin,
    service: Management,
) -> SuccessEnvelope[list[SessionInfo]]:
    items = [SessionInfo.of(s, actor.session_id) for s in service.list_sessions(actor, user_id)]
    return success(items, AuthMessages.SESSIONS)


@router.post("/{user_id}/sessions/revoke", responses=_errors(401, 403, 404))
def revoke_user_sessions(
    user_id: Annotated[int, Path(ge=1)],
    actor: Admin,
    service: Management,
) -> SuccessEnvelope[RevokedSessions]:
    count = service.revoke_sessions(actor, user_id)
    message = AuthMessages.USER_SESSIONS_REVOKED.format(count=count, sessions=sessions_word(count))
    return success(RevokedSessions(count=count), message)
