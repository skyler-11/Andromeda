"""The platform's dashboard cards: account and session counts for administrators."""

from typing import Final

from sqlalchemy import ColumnElement, func, or_, select, true

from app.platform.auth.models import ROLE_RANK, AuthSession, Role, User
from app.platform.dashboard import DashboardCard, DashboardContext


class AccountCardText:
    USERS: Final = "Accounts"
    USERS_HINT: Final = "{active} active"
    LOCKED: Final = "Locked accounts"
    LOCKED_HINT: Final = "Temporarily locked after failed sign-ins"
    # Labels, not secrets; the names only trip the hardcoded-password check.
    PASSWORD_CHANGE: Final = "Awaiting password change"  # noqa: S105
    PASSWORD_CHANGE_HINT: Final = "Accounts that must set a new password"  # noqa: S105
    SESSIONS: Final = "Active sessions"
    SESSIONS_HINT: Final = "Signed-in sessions that have not expired"


def account_cards(context: DashboardContext) -> list[DashboardCard]:
    role = context.user.role
    if ROLE_RANK[role] < ROLE_RANK[Role.ADMIN]:
        return []
    # ADMIN manages USER accounts only, so the counts follow the same scope as the user list.
    # Deleted (anonymised) accounts are not listed, so they are not counted either.
    scope: list[ColumnElement[bool]] = [User.deleted_at.is_(None)]
    if role == Role.ADMIN:
        scope.append(User.role == Role.USER.value)
    session, now = context.session, context.now

    def count(*conditions: ColumnElement[bool]) -> int:
        return session.scalar(select(func.count(User.id)).where(*scope, *conditions)) or 0

    total = count()
    active = count(User.is_active == true())
    locked = count(or_(User.locked_until > now, User.lock_requires_admin == true()))
    must_change = count(User.must_change_password == true(), User.is_active == true())
    sessions = (
        session.scalar(
            select(func.count(AuthSession.id))
            .join(User, User.id == AuthSession.user_id)
            .where(*scope, AuthSession.revoked_at.is_(None), AuthSession.expires_at > now)
        )
        or 0
    )
    return [
        DashboardCard(
            key="accounts",
            label=AccountCardText.USERS,
            value=total,
            tone="info",
            description=AccountCardText.USERS_HINT.format(active=active),
            href="/admin/users",
        ),
        DashboardCard(
            key="active_sessions",
            label=AccountCardText.SESSIONS,
            value=sessions,
            tone="success",
            description=AccountCardText.SESSIONS_HINT,
        ),
        DashboardCard(
            key="locked_accounts",
            label=AccountCardText.LOCKED,
            value=locked,
            tone="danger" if locked else "neutral",
            description=AccountCardText.LOCKED_HINT,
            href="/admin/users",
        ),
        DashboardCard(
            key="password_change_pending",
            label=AccountCardText.PASSWORD_CHANGE,
            value=must_change,
            tone="warning" if must_change else "neutral",
            description=AccountCardText.PASSWORD_CHANGE_HINT,
            href="/admin/users",
        ),
    ]
