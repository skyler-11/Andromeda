"""What every administrative account service shares: the role scope, audit and removal guards."""

from dataclasses import dataclass

from app.platform.audit import AuditEvent, AuditRecorder, AuditValue, NullAuditRecorder
from app.platform.auth.constants import (
    AUDIT_TARGET_USER,
    AuthErrorCodes,
    AuthErrorMessages,
)
from app.platform.auth.models import Role, User
from app.platform.auth.repository import AuthRepository
from app.platform.auth.service import AuthRuntime, Principal
from app.platform.errors import AppError
from app.platform.logging import get_logger


@dataclass
class SuperAdminGuard:
    """Active superadmins left in this transaction, so a bulk action cannot remove them all."""

    active: int

    def is_last(self, user: User) -> bool:
        return user.role == Role.SUPER_ADMIN.value and user.is_active and self.active <= 1

    def removed(self, user: User) -> None:
        if user.role == Role.SUPER_ADMIN.value and user.is_active:
            self.active -= 1


def refuse_self() -> AppError:
    return AppError(409, AuthErrorMessages.USER_IS_SELF, AuthErrorCodes.USER_IS_SELF)


class ManagementBase:
    def __init__(
        self,
        repository: AuthRepository,
        runtime: AuthRuntime,
        audit: AuditRecorder | None = None,
    ) -> None:
        self.repo = repository
        self.runtime = runtime
        self.audit = audit or NullAuditRecorder()
        self.log = get_logger()

    def _audit(self, action: str, actor: Principal, user: User, **details: AuditValue) -> None:
        self._audit_target(action, actor, user.id, user.username, **details)

    def _audit_target(
        self, action: str, actor: Principal, user_id: int, username: str, **details: AuditValue
    ) -> None:
        event = AuditEvent(
            action=action,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type=AUDIT_TARGET_USER,
            target_id=str(user_id),
            details={"username": username, **details},
        )
        self.audit.record(self.repo.session, event)

    def _super_admin_guard(self, actor: Principal, *, removing: bool) -> SuperAdminGuard | None:
        # Only a SUPER_ADMIN can reach superadmin accounts, so only then is the count needed.
        if not removing or actor.role != Role.SUPER_ADMIN:
            return None
        return SuperAdminGuard(self.repo.active_super_admins_for_update())

    @staticmethod
    def _check_removal(actor: Principal, user: User, guard: SuperAdminGuard | None) -> None:
        """Refuse deleting or deactivating the last active superadmin, or oneself."""
        if guard is not None and guard.is_last(user):
            raise AppError(
                409, AuthErrorMessages.LAST_SUPER_ADMIN_DELETE, AuthErrorCodes.LAST_SUPER_ADMIN
            )
        if user.id == actor.user_id:
            raise refuse_self()

    def _managed_user(self, actor: Principal, user_id: int) -> User:
        user = self.repo.user_by_id_for_update(user_id)
        return self._in_scope(actor, user)

    def _visible_user(self, actor: Principal, user_id: int) -> User:
        return self._in_scope(actor, self.repo.session.get(User, user_id))

    @classmethod
    def _removable(cls, actor: Principal, user: User | None, guard: SuperAdminGuard | None) -> User:
        """A delete or deactivate target. Refusing oneself comes before the role scope, so an
        ADMIN removing their own account gets USER_IS_SELF rather than USER_NOT_FOUND."""
        if user is not None and user.deleted_at is None:
            cls._check_removal(actor, user, guard)
        return cls._in_scope(actor, user)

    @staticmethod
    def _in_scope(actor: Principal, user: User | None) -> User:
        # Deleted (anonymised) accounts are kept only for the records that refer to them.
        if user is None or user.deleted_at is not None:
            raise AppError(404, AuthErrorMessages.USER_NOT_FOUND, AuthErrorCodes.USER_NOT_FOUND)
        if actor.role == Role.ADMIN and user.role != Role.USER.value:
            raise AppError(404, AuthErrorMessages.USER_NOT_FOUND, AuthErrorCodes.USER_NOT_FOUND)
        return user

    @staticmethod
    def _require_role_scope(actor: Principal, role: Role) -> None:
        if actor.role == Role.ADMIN and role != Role.USER:
            raise AppError(403, AuthErrorMessages.FORBIDDEN, AuthErrorCodes.FORBIDDEN)
