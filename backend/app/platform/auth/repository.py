"""Queries for users and sessions. Counters and rotation use atomic conditional updates."""

from collections.abc import Sequence
from datetime import datetime
from typing import Any, cast

from sqlalchemy import (
    CursorResult,
    Update,
    delete,
    func,
    or_,
    select,
    true,
    update,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.platform.auth.constants import (
    DELETED_DISPLAY_NAME,
    DELETED_USERNAME,
    UNUSABLE_PASSWORD_HASH,
)
from app.platform.auth.models import (
    ADMIN_LOCK_NETWORK,
    AuthSession,
    LoginThrottle,
    PasswordLink,
    Role,
    User,
)
from app.platform.auth.user_query import UserFilters, user_conditions, user_order


class AuthRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def commit(self) -> None:
        self.session.commit()

    def flush(self) -> None:
        self.session.flush()

    def rollback(self) -> None:
        self.session.rollback()

    def _execute(self, statement: Update) -> CursorResult[Any]:
        return cast(CursorResult[Any], self.session.execute(statement))

    def user_by_username(self, username: str) -> User | None:
        return self.session.scalar(select(User).where(User.username == username))

    def begin_management_write(self) -> None:
        if self.session.get_bind().dialect.name == "sqlite":
            # SQLite ignores FOR UPDATE, so acquire its write lock before reading account state.
            self.session.connection().exec_driver_sql("BEGIN IMMEDIATE")

    def user_by_id_for_update(self, user_id: int) -> User | None:
        return self.session.scalar(
            select(User)
            .where(User.id == user_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )

    def users(self, filters: UserFilters, *, offset: int, limit: int) -> tuple[list[User], int]:
        conditions = user_conditions(filters)
        total = self.session.scalar(select(func.count(User.id)).where(*conditions)) or 0
        rows = self.session.scalars(
            select(User)
            .where(*conditions)
            .order_by(*user_order(filters))
            .offset(offset)
            .limit(limit)
        )
        return list(rows), total

    def count_users(self, filters: UserFilters) -> int:
        return (
            self.session.scalar(select(func.count(User.id)).where(*user_conditions(filters))) or 0
        )

    def users_by_ids_for_update(self, user_ids: Sequence[int]) -> list[User]:
        """Lock the accounts in ID order, so concurrent bulk requests cannot deadlock."""
        rows = self.session.scalars(
            select(User)
            .where(User.id.in_(user_ids))
            .order_by(User.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return list(rows)

    def delete_user(self, user_id: int, username: str) -> None:
        """Remove the account and its platform rows. SQLite does not enforce the cascades."""
        self.session.execute(delete(AuthSession).where(AuthSession.user_id == user_id))
        self.session.execute(delete(PasswordLink).where(PasswordLink.user_id == user_id))
        self.clear_throttles(username)
        self.session.execute(delete(User).where(User.id == user_id))

    def anonymise_user(self, user_id: int, username: str, now: datetime) -> None:
        """Keep the row for the records that refer to it, without anything that identifies or
        admits the person. Earlier audit events are left as they were."""
        # Sessions hold the person's browser and address, so they are deleted, not just revoked.
        self.session.execute(delete(AuthSession).where(AuthSession.user_id == user_id))
        self.session.execute(delete(PasswordLink).where(PasswordLink.user_id == user_id))
        self.clear_throttles(username)
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(
                username=DELETED_USERNAME.format(id=user_id),
                display_name=DELETED_DISPLAY_NAME,
                email=None,
                password_hash=UNUSABLE_PASSWORD_HASH,
                is_active=False,
                must_change_password=False,
                locked_until=None,
                lock_requires_admin=False,
                preferences=None,
                deleted_at=now,
                updated_at=now,
            )
        )

    def active_super_admins_for_update(self) -> int:
        """Serialize concurrent attempts to remove the last active superadmin."""
        ids = self.session.scalars(
            select(User.id)
            .where(User.role == Role.SUPER_ADMIN.value, User.is_active == true())
            .order_by(User.id)
            .with_for_update()
        )
        return len(list(ids))

    def session_with_user(self, session_id: str) -> tuple[AuthSession, User] | None:
        row = self.session.execute(
            select(AuthSession, User)
            .join(User, User.id == AuthSession.user_id)
            .where(AuthSession.id == session_id)
        ).one_or_none()
        return None if row is None else (row[0], row[1])

    def add(self, entity: User | AuthSession | PasswordLink) -> None:
        self.session.add(entity)

    def throttle(self, username: str, network: str) -> LoginThrottle | None:
        return self.session.scalar(
            select(LoginThrottle)
            .where(LoginThrottle.username == username, LoginThrottle.network == network)
            .with_for_update()
        )

    def throttle_for_update(self, username: str, network: str, now: datetime) -> LoginThrottle:
        """The (username, network) row, created when missing. Safe against a concurrent insert."""
        found = self.throttle(username, network)
        if found is not None:
            return found
        row = LoginThrottle(
            username=username, network=network, failures=0, lock_cycles=0, updated_at=now
        )
        try:
            with self.session.begin_nested():
                self.session.add(row)
        except IntegrityError:
            existing = self.throttle(username, network)
            if existing is None:
                raise
            return existing
        return row

    def clear_throttles(self, username: str, network: str | None = None) -> None:
        conditions = [LoginThrottle.username == username]
        if network is not None:
            conditions.append(LoginThrottle.network == network)
        self.session.execute(delete(LoginThrottle).where(*conditions))

    def count_failure(self, throttle_id: int, now: datetime) -> int:
        """Atomically add a failure; returns the new count (safe under concurrent sign-ins)."""
        result = self.session.execute(
            update(LoginThrottle)
            .where(LoginThrottle.id == throttle_id)
            .values(failures=LoginThrottle.failures + 1, updated_at=now)
            .returning(LoginThrottle.failures)
        )
        return int(result.scalar_one())

    def start_lock_cycle(self, throttle_id: int, threshold: int) -> int | None:
        """Atomically turn `threshold` failures into a new lock cycle; only one caller wins."""
        result = self.session.execute(
            update(LoginThrottle)
            .where(LoginThrottle.id == throttle_id, LoginThrottle.failures >= threshold)
            .values(failures=0, lock_cycles=LoginThrottle.lock_cycles + 1)
            .returning(LoginThrottle.lock_cycles)
        )
        cycle = result.scalar_one_or_none()
        return None if cycle is None else int(cycle)

    def set_throttle_lock(self, throttle_id: int, locked_until: datetime | None) -> None:
        self.session.execute(
            update(LoginThrottle)
            .where(LoginThrottle.id == throttle_id)
            .values(locked_until=locked_until)
        )

    def delete_unused_links(self, user_id: int) -> None:
        self.session.execute(
            delete(PasswordLink).where(
                PasswordLink.user_id == user_id, PasswordLink.used_at.is_(None)
            )
        )

    def purge_stale_throttles(self, before: datetime) -> None:
        """Forget networks with no recent failures and no current lock; never admin locks."""
        self.session.execute(
            delete(LoginThrottle).where(
                LoginThrottle.network != ADMIN_LOCK_NETWORK,
                LoginThrottle.updated_at < before,
                or_(LoginThrottle.locked_until.is_(None), LoginThrottle.locked_until < before),
            )
        )

    def mark_user_locked(self, user_id: int, locked_until: datetime, requires_admin: bool) -> None:
        values: dict[str, Any] = {"locked_until": locked_until}
        if requires_admin:
            values["lock_requires_admin"] = True
        self.session.execute(update(User).where(User.id == user_id).values(**values))

    def record_successful_login(self, user_id: int, now: datetime) -> None:
        self.session.execute(update(User).where(User.id == user_id).values(last_login_at=now))

    def set_preferences(self, user_id: int, preferences: str) -> None:
        self.session.execute(update(User).where(User.id == user_id).values(preferences=preferences))

    def rotate_refresh(self, session_id: str, old_hash: str, new_hash: str, now: datetime) -> bool:
        """Compare-and-swap, so two concurrent refreshes cannot both rotate the same token."""
        result = self._execute(
            update(AuthSession)
            .where(
                AuthSession.id == session_id,
                AuthSession.refresh_hash == old_hash,
                AuthSession.revoked_at.is_(None),
            )
            .values(
                refresh_hash=new_hash,
                previous_refresh_hash=old_hash,
                rotated_at=now,
                last_used_at=now,
            )
        )
        return result.rowcount == 1

    def revoke_session(self, session_id: str, now: datetime) -> None:
        self.session.execute(
            update(AuthSession)
            .where(AuthSession.id == session_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )

    def active_sessions(
        self, user_id: int, now: datetime, idle_since: datetime
    ) -> list[AuthSession]:
        """Sessions that can still be used, most recently used first."""
        rows = self.session.scalars(
            select(AuthSession)
            .where(
                AuthSession.user_id == user_id,
                AuthSession.revoked_at.is_(None),
                AuthSession.expires_at > now,
                AuthSession.last_used_at >= idle_since,
            )
            .order_by(AuthSession.last_used_at.desc(), AuthSession.id)
        )
        return list(rows)

    def revoke_own_session(self, user_id: int, session_id: str, now: datetime) -> bool:
        result = self._execute(
            update(AuthSession)
            .where(
                AuthSession.id == session_id,
                AuthSession.user_id == user_id,
                AuthSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        return result.rowcount == 1

    def purge_finished_sessions(self, before: datetime, idle_before: datetime) -> int:
        """Delete sessions that ended before `before`, with the browser and address they kept."""
        result = self.session.execute(
            delete(AuthSession).where(
                or_(
                    AuthSession.expires_at < before,
                    AuthSession.revoked_at < before,
                    AuthSession.last_used_at < idle_before,
                )
            )
        )
        return int(cast(CursorResult[Any], result).rowcount)

    def purge_old_links(self, before: datetime) -> int:
        result = self.session.execute(
            delete(PasswordLink).where(
                or_(PasswordLink.used_at < before, PasswordLink.expires_at < before)
            )
        )
        return int(cast(CursorResult[Any], result).rowcount)

    def revoke_other_sessions(self, user_id: int, keep_session_id: str, now: datetime) -> int:
        result = self._execute(
            update(AuthSession)
            .where(
                AuthSession.user_id == user_id,
                AuthSession.id != keep_session_id,
                AuthSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        return int(result.rowcount)

    def revoke_user_sessions(self, user_id: int, now: datetime) -> int:
        result = self._execute(
            update(AuthSession)
            .where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        return int(result.rowcount)

    def unlock_user(self, user_id: int, username: str) -> None:
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(locked_until=None, lock_requires_admin=False)
        )
        self.clear_throttles(username)

    def reset_user_password(
        self, user_id: int, username: str, password_hash: str, now: datetime
    ) -> None:
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(
                password_hash=password_hash,
                must_change_password=True,
                locked_until=None,
                lock_requires_admin=False,
                updated_at=now,
            )
        )
        self.clear_throttles(username)
        self.delete_unused_links(user_id)
        self.revoke_user_sessions(user_id, now)

    def set_password(self, user_id: int, password_hash: str, *, must_change: bool) -> None:
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(password_hash=password_hash, must_change_password=must_change)
        )
