"""Administrative account management rules: list, export, create, update, unlock, reset.

Deleting accounts and bulk actions are in user_removal.py; shared rules in management_base.py.
"""

import secrets
from datetime import timedelta
from math import ceil

from sqlalchemy.exc import IntegrityError

from app.platform.audit import AuditEvent, AuditRecorder
from app.platform.auth import passwords
from app.platform.auth.constants import (
    AUDIT_TARGET_USERS,
    USERS_EXPORT_MAX_ROWS,
    AuthAuditActions,
    AuthErrorCodes,
    AuthErrorMessages,
    AuthLogEvents,
)
from app.platform.auth.management_base import ManagementBase, refuse_self
from app.platform.auth.models import AuthSession, Role, User
from app.platform.auth.password_links import PasswordLinks
from app.platform.auth.repository import AuthRepository
from app.platform.auth.schemas import CreateUserRequest, UpdateManagedUserRequest
from app.platform.auth.service import AuthRuntime, Principal
from app.platform.auth.user_query import UserFilters, UserListParams
from app.platform.errors import AppError


class UserManagementService(ManagementBase):
    def __init__(
        self,
        repository: AuthRepository,
        runtime: AuthRuntime,
        audit: AuditRecorder | None = None,
        links: PasswordLinks | None = None,
    ) -> None:
        super().__init__(repository, runtime, audit)
        self.links = links if links is not None and links.available else None

    def _filters(self, actor: Principal, params: UserListParams) -> UserFilters:
        if actor.role == Role.ADMIN:
            # Asking for a role outside the ADMIN's scope matches nothing, as if it had no members.
            in_scope = params.role in (None, Role.USER)
            roles: tuple[str, ...] | None = (Role.USER.value,) if in_scope else ()
        else:
            roles = None if params.role is None else (params.role.value,)
        search = params.search.strip() if params.search and params.search.strip() else None
        return UserFilters(
            now=self.runtime.clock(),
            roles=roles,
            status=params.status,
            search=search,
            sort=params.sort,
            order=params.order,
        )

    def list_users(
        self, actor: Principal, page: int, page_size: int, params: UserListParams
    ) -> tuple[list[User], int, int]:
        users, total = self.repo.users(
            self._filters(actor, params), offset=(page - 1) * page_size, limit=page_size
        )
        return users, total, ceil(total / page_size)

    def export_users(
        self, actor: Principal, params: UserListParams, file_format: str
    ) -> list[User]:
        """Every matching account in list order, up to USERS_EXPORT_MAX_ROWS; audited."""
        filters = self._filters(actor, params)
        if self.repo.count_users(filters) > USERS_EXPORT_MAX_ROWS:
            raise AppError(
                400,
                AuthErrorMessages.USERS_EXPORT_TOO_LARGE.format(limit=USERS_EXPORT_MAX_ROWS),
                AuthErrorCodes.USERS_EXPORT_TOO_LARGE,
            )
        users, _ = self.repo.users(filters, offset=0, limit=USERS_EXPORT_MAX_ROWS)
        event = AuditEvent(
            action=AuthAuditActions.USERS_EXPORTED,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type=AUDIT_TARGET_USERS,
            details={
                "format": file_format,
                "rows": len(users),
                "role": params.role.value if params.role else None,
                "status": params.status.value if params.status else None,
                "search": filters.search,
                "sort": params.sort.value,
                "order": params.order,
            },
        )
        self.audit.record(self.repo.session, event)
        self.repo.commit()
        self.log.info(
            AuthLogEvents.USERS_EXPORTED,
            actor_id=actor.user_id,
            format=file_format,
            rows=len(users),
        )
        return users

    def create_user(self, actor: Principal, request: CreateUserRequest) -> User:
        self._require_role_scope(actor, request.role)
        if request.temporary_password is not None:
            self._validate_temporary_password(request.temporary_password)
            initial = request.temporary_password
        else:
            self._links().require_available(request.email)
            # Unusable until the link is used: nobody, including the administrator, knows it.
            initial = secrets.token_urlsafe(32)
        user = User(
            username=request.username,
            display_name=request.display_name,
            email=request.email,
            password_hash=passwords.hash_password(initial),
            role=request.role.value,
            is_active=True,
            must_change_password=True,
        )
        self.repo.add(user)
        try:
            self.repo.flush()
        except IntegrityError:
            self.repo.rollback()
            raise AppError(
                409, AuthErrorMessages.USERNAME_EXISTS, AuthErrorCodes.USERNAME_EXISTS
            ) from None
        self._audit(AuthAuditActions.USER_CREATED, actor, user, role=user.role)
        if request.send_setup_link:
            self._links().send(user, actor.user_id, actor.username, "setup")
        self.repo.commit()
        self.log.info(
            AuthLogEvents.USER_CREATED, actor_id=actor.user_id, user_id=user.id, role=user.role
        )
        return user

    def update_user(
        self, actor: Principal, user_id: int, request: UpdateManagedUserRequest
    ) -> User:
        self.repo.begin_management_write()
        # Acquire superadmin locks before the target lock to keep a consistent lock order.
        active_super_admins = (
            self.repo.active_super_admins_for_update()
            if actor.role == Role.SUPER_ADMIN
            and (request.role is not None or request.is_active is not None)
            else None
        )
        target = self.repo.user_by_id_for_update(user_id)
        if target is not None and target.deleted_at is None:
            # Both refusals come before the role scope, as for delete: an ADMIN changing their
            # own role or deactivating themselves gets USER_IS_SELF rather than a 404.
            next_role = request.role if request.role is not None else Role(target.role)
            next_active = request.is_active if request.is_active is not None else target.is_active
            if (
                target.role == Role.SUPER_ADMIN.value
                and target.is_active
                and (next_role != Role.SUPER_ADMIN or not next_active)
                and active_super_admins is not None
                and active_super_admins <= 1
            ):
                raise AppError(
                    409, AuthErrorMessages.LAST_SUPER_ADMIN, AuthErrorCodes.LAST_SUPER_ADMIN
                )
            # Saving your own unchanged role or active state is allowed, so a full form works.
            if target.id == actor.user_id and (
                next_role.value != target.role or next_active != target.is_active
            ):
                raise refuse_self()
        user = self._in_scope(actor, target)
        now = self.runtime.clock()
        if "display_name" in request.model_fields_set and request.display_name is not None:
            user.display_name = request.display_name
        if "email" in request.model_fields_set:
            user.email = request.email
        if "role" in request.model_fields_set and request.role is not None:
            self._require_role_scope(actor, request.role)
            user.role = request.role.value
        if "is_active" in request.model_fields_set and request.is_active is not None:
            user.is_active = request.is_active
            if not request.is_active:
                self.repo.revoke_user_sessions(user.id, now)
        changed = sorted(request.model_fields_set)
        # A link sent to an old address or under an old role must not outlive the change.
        if {"email", "role", "is_active"} & request.model_fields_set:
            self.repo.delete_unused_links(user.id)
        self._audit(
            AuthAuditActions.USER_UPDATED,
            actor,
            user,
            fields=",".join(changed),
            role=user.role,
            is_active=user.is_active,
        )
        self.repo.commit()
        self.log.info(
            AuthLogEvents.USER_UPDATED,
            actor_id=actor.user_id,
            user_id=user.id,
            fields=changed,
        )
        return user

    def unlock_user(self, actor: Principal, user_id: int) -> User:
        self.repo.begin_management_write()
        user = self._managed_user(actor, user_id)
        self.repo.unlock_user(user.id, user.username)
        self._audit(AuthAuditActions.USER_UNLOCKED, actor, user)
        self.repo.commit()
        self.log.info(AuthLogEvents.USER_UNLOCKED, actor_id=actor.user_id, user_id=user.id)
        return user

    def reset_password(
        self, actor: Principal, user_id: int, temporary_password: str | None
    ) -> User:
        """Set a temporary password, or with None email a one-time set-password link.

        A link leaves the current password working until it is used, so a user who simply
        forgot theirs is not locked out by the reset itself.
        """
        self.repo.begin_management_write()
        user = self._managed_user(actor, user_id)
        if temporary_password is None:
            self._links().send(user, actor.user_id, actor.username, "reset")
            self.repo.commit()
            return user
        self._validate_temporary_password(temporary_password)
        now = self.runtime.clock()
        self.repo.reset_user_password(
            user.id, user.username, passwords.hash_password(temporary_password), now
        )
        self._audit(AuthAuditActions.USER_PASSWORD_RESET, actor, user)
        self.repo.commit()
        self.log.info(AuthLogEvents.USER_PASSWORD_RESET, actor_id=actor.user_id, user_id=user.id)
        return user

    def list_sessions(self, actor: Principal, user_id: int) -> list[AuthSession]:
        user = self._visible_user(actor, user_id)
        now = self.runtime.clock()
        idle = timedelta(minutes=self.runtime.settings.session_idle_minutes)
        return self.repo.active_sessions(user.id, now, now - idle)

    def revoke_sessions(self, actor: Principal, user_id: int) -> int:
        """Sign the user out everywhere; their next request asks them to sign in again."""
        self.repo.begin_management_write()
        user = self._managed_user(actor, user_id)
        count = self.repo.revoke_user_sessions(user.id, self.runtime.clock())
        self._audit(AuthAuditActions.USER_SESSIONS_REVOKED, actor, user, count=count)
        self.repo.commit()
        self.log.info(
            AuthLogEvents.SESSIONS_REVOKED, actor_id=actor.user_id, user_id=user.id, count=count
        )
        return count

    def _links(self) -> PasswordLinks:
        if self.links is None:
            raise AppError(
                400, AuthErrorMessages.PASSWORD_LINK_UNAVAILABLE, AuthErrorCodes.LINK_UNAVAILABLE
            )
        return self.links

    def _validate_temporary_password(self, password: str) -> None:
        min_length = self.runtime.settings.password_min_length
        if len(password) < min_length:
            raise AppError(
                400,
                AuthErrorMessages.PASSWORD_TOO_SHORT.format(min_length=min_length),
                AuthErrorCodes.PASSWORD_POLICY,
            )
