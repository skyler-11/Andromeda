"""Filters and sort order for listing and exporting managed accounts, and their SQL."""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Any, Literal

from sqlalchemy import ColumnElement, and_, case, false, func, or_, true
from sqlalchemy.orm import InstrumentedAttribute
from sqlalchemy.sql.elements import UnaryExpression

from app.platform.auth.models import ROLE_RANK, Role, User

SortOrder = Literal["asc", "desc"]


class UserStatus(StrEnum):
    """Exclusive, in this precedence: inactive, then locked, then active.

    `locked` means an active account that is locked out now: by an unexpired per-network lock
    (`lockedUntil` in the future) or a lock only an administrator can clear (`requiresUnlock`).
    """

    ACTIVE = "active"
    INACTIVE = "inactive"
    LOCKED = "locked"


class UserSort(StrEnum):
    USERNAME = "username"
    DISPLAY_NAME = "displayName"
    ROLE = "role"
    LAST_LOGIN_AT = "lastLoginAt"
    CREATED_AT = "createdAt"


@dataclass(frozen=True)
class UserListParams:
    """What the administrator asked for; the service narrows it to the actor's scope."""

    role: Role | None = None
    status: UserStatus | None = None
    search: str | None = None
    sort: UserSort = UserSort.USERNAME
    order: SortOrder = "asc"


@dataclass(frozen=True)
class UserFilters:
    # Locks are compared with this time (the `locked` and `active` statuses).
    now: datetime
    # Role values; None means every role the actor may see.
    roles: tuple[str, ...] | None = None
    status: UserStatus | None = None
    search: str | None = None
    sort: UserSort = UserSort.USERNAME
    order: SortOrder = "asc"


def user_conditions(filters: UserFilters) -> list[ColumnElement[bool]]:
    """WHERE clauses for the list, export and counts. Deleted accounts never match."""
    conditions: list[ColumnElement[bool]] = [User.deleted_at.is_(None)]
    if filters.roles is not None:
        # An empty tuple is a role outside the actor's scope: nothing matches.
        conditions.append(User.role.in_(filters.roles) if filters.roles else false())
    if filters.search:
        term = filters.search.lower()
        conditions.append(
            or_(
                func.lower(User.username).contains(term, autoescape=True),
                func.lower(User.display_name).contains(term, autoescape=True),
                func.lower(User.email).contains(term, autoescape=True),
            )
        )
    if filters.status is not None:
        conditions.extend(_status_conditions(filters.status, filters.now))
    return conditions


def _status_conditions(status: UserStatus, now: datetime) -> list[ColumnElement[bool]]:
    if status == UserStatus.INACTIVE:
        return [User.is_active == false()]
    # Spelled out rather than NOT(locked): a NULL lockedUntil would make NOT(...) unknown.
    locked = or_(User.locked_until > now, User.lock_requires_admin == true())
    unlocked = and_(
        or_(User.locked_until.is_(None), User.locked_until <= now),
        User.lock_requires_admin == false(),
    )
    return [User.is_active == true(), locked if status == UserStatus.LOCKED else unlocked]


_ROLE_ORDER = case({role.value: rank for role, rank in ROLE_RANK.items()}, value=User.role)
_SORT_COLUMNS: dict[UserSort, ColumnElement[Any] | InstrumentedAttribute[Any]] = {
    UserSort.USERNAME: User.username,
    UserSort.DISPLAY_NAME: func.lower(User.display_name),
    # By privilege (USER, ADMIN, SUPER_ADMIN), not alphabetically.
    UserSort.ROLE: _ROLE_ORDER,
    UserSort.LAST_LOGIN_AT: User.last_login_at,
    UserSort.CREATED_AT: User.created_at,
}


def user_order(filters: UserFilters) -> list[UnaryExpression[Any]]:
    """ORDER BY for the list and export, ending with the ID so pages are stable."""
    descending = filters.order == "desc"
    column = _SORT_COLUMNS[filters.sort]
    order = [column.desc() if descending else column.asc()]
    if filters.sort == UserSort.LAST_LOGIN_AT:
        # Never-signed-in accounts last in both directions. NULLS LAST is not portable (SQLite
        # before 3.30 lacks it, and the databases disagree on the default), so sort a flag first.
        never = case((User.last_login_at.is_(None), 1), else_=0)
        order.insert(0, never.asc())
    # The ID makes equal values page consistently.
    order.append(User.id.desc() if descending else User.id.asc())
    return order
