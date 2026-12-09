"""Account list downloads. Only what the list shows: never hashes, tokens or lock counters."""

from collections.abc import Iterator, Sequence
from datetime import datetime

from app.platform.auth.constants import USERS_EXPORT_COLUMNS, USERS_EXPORT_SHEET
from app.platform.auth.models import User
from app.platform.auth.user_query import UserStatus
from app.platform.tabular import CellValue, csv_chunks, xlsx_bytes


def status_of(user: User, now: datetime) -> UserStatus:
    """The same precedence as the `status` filter: inactive, then locked, then active."""
    if not user.is_active:
        return UserStatus.INACTIVE
    if user.lock_requires_admin or (user.locked_until is not None and user.locked_until > now):
        return UserStatus.LOCKED
    return UserStatus.ACTIVE


def _row(user: User, now: datetime) -> tuple[CellValue, ...]:
    return (
        user.username,
        user.display_name,
        user.email,
        user.role,
        status_of(user, now).value,
        user.last_login_at,
        user.created_at,
    )


def users_csv(users: Sequence[User], now: datetime) -> Iterator[str]:
    return csv_chunks(USERS_EXPORT_COLUMNS, (_row(user, now) for user in users))


def users_xlsx(users: Sequence[User], now: datetime) -> bytes:
    return xlsx_bytes(USERS_EXPORT_SHEET, USERS_EXPORT_COLUMNS, (_row(user, now) for user in users))
