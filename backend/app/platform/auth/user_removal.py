"""Deleting accounts and bulk actions: the account-removal rules of user management."""

from datetime import datetime

from app.platform.audit import AuditRecorder
from app.platform.auth.constants import AuthAuditActions, AuthLogEvents
from app.platform.auth.management_base import ManagementBase, SuperAdminGuard
from app.platform.auth.models import User
from app.platform.auth.references import UserReference, referencing
from app.platform.auth.repository import AuthRepository
from app.platform.auth.schemas import BulkAction, BulkOutcome, BulkUserResult, DeleteOutcome
from app.platform.auth.service import AuthRuntime, Principal
from app.platform.errors import AppError


class UserRemovalService(ManagementBase):
    def __init__(
        self,
        repository: AuthRepository,
        runtime: AuthRuntime,
        audit: AuditRecorder | None = None,
        references: tuple[UserReference, ...] = (),
    ) -> None:
        super().__init__(repository, runtime, audit)
        self.references = references

    def delete_user(self, actor: Principal, user_id: int) -> DeleteOutcome:
        """Remove an account that never signed in and nothing refers to; otherwise anonymise it."""
        self.repo.begin_management_write()
        # Superadmin locks before the target lock, as in update_user.
        guard = self._super_admin_guard(actor, removing=True)
        user = self._removable(actor, self.repo.user_by_id_for_update(user_id), guard)
        outcome = self._delete(actor, user, guard, self.runtime.clock())
        self.repo.commit()
        return outcome

    def bulk(
        self, actor: Principal, action: BulkAction, user_ids: list[int]
    ) -> list[BulkUserResult]:
        """Apply one action to each account in one transaction, reporting each one's result.

        Every account gets the single-user route's checks; a refused or unknown account is a
        failed item and does not stop the others. Accounts are locked and processed in ID order.
        """
        self.repo.begin_management_write()
        removing = action in ("deactivate", "delete")
        guard = self._super_admin_guard(actor, removing=removing)
        found = {user.id: user for user in self.repo.users_by_ids_for_update(sorted(user_ids))}
        now = self.runtime.clock()
        by_id: dict[int, BulkUserResult] = {}
        for user_id in sorted(user_ids):
            try:
                target = found.get(user_id)
                user = (
                    self._removable(actor, target, guard)
                    if removing
                    else self._in_scope(actor, target)
                )
                outcome = self._apply(action, actor, user, guard, now)
            except AppError as error:
                by_id[user_id] = BulkUserResult(
                    user_id=user_id, ok=False, code=error.error_code, message=error.message
                )
            else:
                by_id[user_id] = BulkUserResult(user_id=user_id, ok=True, outcome=outcome)
        self.repo.commit()
        results = [by_id[user_id] for user_id in user_ids]
        succeeded = sum(result.ok for result in results)
        self.log.info(
            AuthLogEvents.USERS_BULK,
            actor_id=actor.user_id,
            action=action,
            succeeded=succeeded,
            failed=len(results) - succeeded,
        )
        return results

    def _apply(
        self,
        action: BulkAction,
        actor: Principal,
        user: User,
        guard: SuperAdminGuard | None,
        now: datetime,
    ) -> BulkOutcome:
        if action == "delete":
            return self._delete(actor, user, guard, now)
        if action == "revokeSessions":
            count = self.repo.revoke_user_sessions(user.id, now)
            self._audit(AuthAuditActions.USER_SESSIONS_REVOKED, actor, user, count=count, bulk=True)
            return "revoked"
        activate = action == "activate"
        if not activate:
            self._check_removal(actor, user, guard)
        if user.is_active == activate:
            return "unchanged"
        if not activate and guard is not None:
            guard.removed(user)
        user.is_active = activate
        if not activate:
            self.repo.revoke_user_sessions(user.id, now)
        self.repo.delete_unused_links(user.id)
        self._audit(
            AuthAuditActions.USER_UPDATED,
            actor,
            user,
            fields="is_active",
            role=user.role,
            is_active=user.is_active,
            bulk=True,
        )
        return "activated" if activate else "deactivated"

    def _delete(
        self, actor: Principal, user: User, guard: SuperAdminGuard | None, now: datetime
    ) -> DeleteOutcome:
        self._check_removal(actor, user, guard)
        user_id, username = user.id, user.username
        references = referencing(self.references, self.repo.session, user_id)
        outcome: DeleteOutcome = (
            "deleted" if user.last_login_at is None and not references else "anonymised"
        )
        if guard is not None:
            guard.removed(user)
        if outcome == "deleted":
            self.repo.delete_user(user_id, username)
        else:
            self.repo.anonymise_user(user_id, username, now)
        # The original username stays in the audit trail, which is the record of who existed.
        self._audit_target(
            AuthAuditActions.USER_DELETED,
            actor,
            user_id,
            username,
            outcome=outcome,
            references=",".join(references) or None,
        )
        self.log.info(
            AuthLogEvents.USER_DELETED, actor_id=actor.user_id, user_id=user_id, outcome=outcome
        )
        return outcome
