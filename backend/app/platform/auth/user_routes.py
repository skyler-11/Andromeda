"""Administrative user-management endpoints."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Path, Query, Request, Response, status
from fastapi.responses import StreamingResponse

from app.platform.auth.constants import AuthMessages, sessions_word
from app.platform.auth.dependencies import get_auth_service, get_password_links, require_role
from app.platform.auth.management import UserManagementService
from app.platform.auth.models import Role
from app.platform.auth.password_links import PasswordLinks
from app.platform.auth.rate_limits import limit_by_client
from app.platform.auth.references import UserReference, get_user_references
from app.platform.auth.schemas import (
    BulkUserRequest,
    BulkUserResponse,
    CreateUserRequest,
    DeletedUser,
    ManagedUser,
    ManagedUserPage,
    ResetPasswordRequest,
    RevokedSessions,
    SessionInfo,
    UpdateManagedUserRequest,
)
from app.platform.auth.service import AuthService, Principal
from app.platform.auth.user_export import users_csv, users_xlsx
from app.platform.auth.user_query import SortOrder, UserListParams, UserSort, UserStatus
from app.platform.auth.user_removal import UserRemovalService
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success
from app.platform.tabular import attachment, download_responses

router = APIRouter(prefix="/admin/users", tags=["user management"])

Admin = Annotated[Principal, Depends(require_role(Role.ADMIN))]
Auth = Annotated[AuthService, Depends(get_auth_service)]
Links = Annotated[PasswordLinks, Depends(get_password_links)]
References = Annotated[tuple[UserReference, ...], Depends(get_user_references)]
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
SENSITIVE = [Depends(limit_by_client("sensitive"))]


def _management_service(auth: Auth, links: Links) -> UserManagementService:
    return UserManagementService(auth.repo, auth.runtime, auth.audit, links)


def _removal_service(auth: Auth, references: References) -> UserRemovalService:
    return UserRemovalService(auth.repo, auth.runtime, auth.audit, references)


Management = Annotated[UserManagementService, Depends(_management_service)]
Removal = Annotated[UserRemovalService, Depends(_removal_service)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


def user_list_params(
    search: Annotated[str | None, Query(max_length=100)] = None,
    role: Role | None = None,
    status: UserStatus | None = None,
    sort: UserSort = UserSort.USERNAME,
    order: SortOrder = "asc",
) -> UserListParams:
    return UserListParams(role=role, status=status, search=search, sort=sort, order=order)


ListParams = Annotated[UserListParams, Depends(user_list_params)]


@router.get("", responses=_errors(401, 403))
def list_users(
    actor: Admin,
    service: Management,
    params: ListParams,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
) -> SuccessEnvelope[ManagedUserPage]:
    users, total, total_pages = service.list_users(actor, page, page_size, params)
    result = ManagedUserPage(
        items=[ManagedUser.of(user) for user in users],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=total_pages,
    )
    return success(result, AuthMessages.USERS_LISTED)


@router.get(
    "/export",
    response_class=StreamingResponse,
    responses=download_responses("text/csv", XLSX) | _errors(400, 401, 403),
)
def export_users(
    request: Request,
    actor: Admin,
    service: Management,
    params: ListParams,
    file_format: Annotated[Literal["csv", "xlsx"], Query(alias="format")] = "csv",
) -> Response:
    """Every matching account in list order, with the list's filters, scope and sort."""
    users = service.export_users(actor, params, file_format)
    now = service.runtime.clock()
    stamp = now.strftime("%Y%m%d-%H%M%S")
    filename = f"{request.app.state.settings.short_name}-users-{stamp}.{file_format}"
    if file_format == "xlsx":
        return Response(users_xlsx(users, now), media_type=XLSX, headers=attachment(filename))
    return StreamingResponse(
        users_csv(users, now), media_type="text/csv; charset=utf-8", headers=attachment(filename)
    )


@router.post("/bulk", responses=_errors(401, 403, 429), dependencies=SENSITIVE)
def bulk_users(
    body: BulkUserRequest, actor: Admin, service: Removal
) -> SuccessEnvelope[BulkUserResponse]:
    results = service.bulk(actor, body.action, body.user_ids)
    succeeded = sum(result.ok for result in results)
    failed = len(results) - succeeded
    data = BulkUserResponse(results=results, succeeded=succeeded, failed=failed)
    return success(data, AuthMessages.BULK_DONE.format(succeeded=succeeded, failed=failed))


@router.delete("/{user_id}", responses=_errors(401, 403, 404, 409, 429), dependencies=SENSITIVE)
def delete_user(
    user_id: Annotated[int, Path(ge=1)],
    actor: Admin,
    service: Removal,
) -> SuccessEnvelope[DeletedUser]:
    outcome = service.delete_user(actor, user_id)
    message = AuthMessages.USER_DELETED if outcome == "deleted" else AuthMessages.USER_ANONYMISED
    return success(DeletedUser(outcome=outcome), message)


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
