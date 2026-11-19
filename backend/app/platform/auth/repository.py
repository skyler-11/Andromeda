"""Queries for users and sessions. Counters and rotation use atomic conditional updates."""

from datetime import datetime
from typing import Any, cast

from sqlalchemy import CursorResult, Update, select, update
from sqlalchemy.orm import Session

from app.platform.auth.models import AuthSession, User


class AuthRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def commit(self) -> None:
        self.session.commit()

    def _execute(self, statement: Update) -> CursorResult[Any]:
        return cast(CursorResult[Any], self.session.execute(statement))

    def user_by_username(self, username: str) -> User | None:
        return self.session.scalar(select(User).where(User.username == username))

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

    def set_password(self, user_id: int, password_hash: str, *, must_change: bool) -> None:
        self.session.execute(
            update(User)
            .where(User.id == user_id)
            .values(password_hash=password_hash, must_change_password=must_change)
        )
