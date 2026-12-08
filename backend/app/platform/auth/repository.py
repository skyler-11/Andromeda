"""Queries for users and sessions. Counters and rotation use atomic conditional updates."""

from datetime import datetime
from typing import Any, cast

from sqlalchemy import CursorResult, Update, func, or_, select, true, update
from sqlalchemy.orm import Session

from app.platform.auth.models import AuthSession, Role, User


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

    def users(
        self,
        *,
        offset: int,
        limit: int,
        search: str | None,
        role: str | None,
    ) -> tuple[list[User], int]:
        filters = []
        if role is not None:
            filters.append(User.role == role)
        if search:
            term = search.lower()
            filters.append(
                or_(
                    func.lower(User.username).contains(term, autoescape=True),
                    func.lower(User.display_name).contains(term, autoescape=True),
                    func.lower(User.email).contains(term, autoescape=True),
                )
            )
        total = self.session.scalar(select(func.count(User.id)).where(*filters)) or 0
        rows = self.session.scalars(
            select(User)
            .where(*filters)
            .order_by(User.created_at.desc(), User.id.desc())
            .offset(offset)
            .limit(limit)
        )
        return list(rows), total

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

    def add(self, entity: User | AuthSession) -> None:
        self.session.add(entity)

    def record_failed_login(self, user_id: int, threshold: int, lock_until: datetime) -> bool:
        """Count a failure; lock and reset the counter at the threshold. Returns True if locked."""
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(failed_login_count=User.failed_login_count + 1)
        )
        if threshold <= 0:
            return False
        locked = self._execute(
            update(User)
            .where(User.id == user_id, User.failed_login_count >= threshold)
            .values(failed_login_count=0, locked_until=lock_until)
        )
        return locked.rowcount == 1

    def record_successful_login(self, user_id: int, now: datetime) -> None:
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(failed_login_count=0, locked_until=None, last_login_at=now)
        )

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

    def revoke_other_sessions(self, user_id: int, keep_session_id: str, now: datetime) -> None:
        self.session.execute(
            update(AuthSession)
            .where(
                AuthSession.user_id == user_id,
                AuthSession.id != keep_session_id,
                AuthSession.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )

    def revoke_user_sessions(self, user_id: int, now: datetime) -> None:
        self.session.execute(
            update(AuthSession)
            .where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )

    def unlock_user(self, user_id: int) -> None:
        self.session.execute(
            update(User).where(User.id == user_id).values(failed_login_count=0, locked_until=None)
        )

    def reset_user_password(self, user_id: int, password_hash: str, now: datetime) -> None:
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(
                password_hash=password_hash,
                must_change_password=True,
                failed_login_count=0,
                locked_until=None,
                updated_at=now,
            )
        )
        self.revoke_user_sessions(user_id, now)

    def set_password(self, user_id: int, password_hash: str, *, must_change: bool) -> None:
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(password_hash=password_hash, must_change_password=must_change)
        )
