"""Administrative account management rules."""

import secrets
from datetime import timedelta
from math import ceil

from sqlalchemy.exc import IntegrityError

from app.platform.audit import AuditEvent, AuditRecorder, AuditValue, NullAuditRecorder
from app.platform.auth import passwords
from app.platform.auth.constants import (
    AUDIT_TARGET_USER,
    AuthAuditActions,
    AuthErrorCodes,
    AuthErrorMessages,
    AuthLogEvents,
)
from app.platform.auth.models import AuthSession, Role, User
from app.platform.auth.password_links import PasswordLinks
from app.platform.auth.repository import AuthRepository
from app.platform.auth.schemas import CreateUserRequest, UpdateManagedUserRequest
from app.platform.auth.service import AuthRuntime, Principal
from app.platform.errors import AppError
from app.platform.logging import get_logger


class UserManagementService:
    def __init__(
        self,
        repository: AuthRepository,
        runtime: AuthRuntime,
        audit: AuditRecorder | None = None,
        links: PasswordLinks | None = None,
    ) -> None:
        self.repo = repository
        self.runtime = runtime
        self.audit = audit or NullAuditRecorder()
        self.links = links if links is not None and links.available else None
        self.log = get_logger()

    def _audit(self, action: str, actor: Principal, user: User, **details: AuditValue) -> None:
        event = AuditEvent(
            action=action,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type=AUDIT_TARGET_USER,
            target_id=str(user.id),
            details={"username": user.username, **details},
        )
        self.audit.record(self.repo.session, event)

    def list_users(
        self, actor: Principal, page: int, page_size: int, search: str | None
    ) -> tuple[list[User], int, int]:
        role = Role.USER.value if actor.role == Role.ADMIN else None
        normalized_search = search.strip() if search and search.strip() else None
        users, total = self.repo.users(
            offset=(page - 1) * page_size,
            limit=page_size,
            search=normalized_search,
            role=role,
        )
        return users, total, ceil(total / page_size)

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
        user = self._managed_user(actor, user_id)
        next_role = request.role if request.role is not None else Role(user.role)
        next_active = request.is_active if request.is_active is not None else user.is_active
        if (
            user.role == Role.SUPER_ADMIN.value
            and user.is_active
            and (next_role != Role.SUPER_ADMIN or not next_active)
            and active_super_admins is not None
            and active_super_admins <= 1
        ):
            raise AppError(409, AuthErrorMessages.LAST_SUPER_ADMIN, AuthErrorCodes.LAST_SUPER_ADMIN)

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

    def _managed_user(self, actor: Principal, user_id: int) -> User:
        user = self.repo.user_by_id_for_update(user_id)
        return self._in_scope(actor, user)

    def _visible_user(self, actor: Principal, user_id: int) -> User:
        return self._in_scope(actor, self.repo.session.get(User, user_id))

    @staticmethod
    def _in_scope(actor: Principal, user: User | None) -> User:
        if user is None:
            raise AppError(404, AuthErrorMessages.USER_NOT_FOUND, AuthErrorCodes.USER_NOT_FOUND)
        if actor.role == Role.ADMIN and user.role != Role.USER.value:
            raise AppError(404, AuthErrorMessages.USER_NOT_FOUND, AuthErrorCodes.USER_NOT_FOUND)
        return user

    @staticmethod
    def _require_role_scope(actor: Principal, role: Role) -> None:
        if actor.role == Role.ADMIN and role != Role.USER:
            raise AppError(403, AuthErrorMessages.FORBIDDEN, AuthErrorCodes.FORBIDDEN)

    def _validate_temporary_password(self, password: str) -> None:
        min_length = self.runtime.settings.password_min_length
        if len(password) < min_length:
            raise AppError(
                400,
                AuthErrorMessages.PASSWORD_TOO_SHORT.format(min_length=min_length),
                AuthErrorCodes.PASSWORD_POLICY,
            )
