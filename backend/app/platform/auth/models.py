"""Authentication and session persistence. Table names avoid Oracle reserved words."""

from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Identity,
    Integer,
    String,
    UniqueConstraint,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.platform.database import Base, UtcDateTime, utcnow


class Role(StrEnum):
    SUPER_ADMIN = "SUPER_ADMIN"
    ADMIN = "ADMIN"
    USER = "USER"


ROLE_RANK = {Role.USER: 1, Role.ADMIN: 2, Role.SUPER_ADMIN: 3}
ADMIN_LOCK_NETWORK = "*"
USER_AGENT_MAX = 300
PREFERENCES_MAX = 1000

_ROLE_VALUES = ", ".join(f"'{role.value}'" for role in Role)


class User(Base):
    __tablename__ = "auth_users"
    __table_args__ = (CheckConstraint(f"role IN ({_ROLE_VALUES})", name="role"),)

    id: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    username: Mapped[str] = mapped_column(String(150), unique=True)
    display_name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str | None] = mapped_column(String(320))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    # When the latest network-scoped lock ends (shown to administrators; locks are per network).
    locked_until: Mapped[datetime | None] = mapped_column(UtcDateTime)
    # Set after repeated lock cycles; only an administrator's unlock clears it.
    # Existing rows start unlocked; the server default also lets the column be added to them.
    lock_requires_admin: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=false()
    )
    last_login_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    # Display preferences as JSON (theme, accent, layout); None means the defaults.
    preferences: Mapped[str | None] = mapped_column(String(PREFERENCES_MAX))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow, onupdate=utcnow)
    # Set when an administrator deleted an account that had to be kept (anonymised) because it
    # had signed in or other records refer to it. Such accounts are invisible to management.
    deleted_at: Mapped[datetime | None] = mapped_column(UtcDateTime)


class AuthSession(Base):
    """One login. Holds the hash of the current refresh token and the one it replaced."""

    __tablename__ = "auth_sessions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("auth_users.id", ondelete="CASCADE"), index=True
    )
    refresh_hash: Mapped[str] = mapped_column(String(64))
    previous_refresh_hash: Mapped[str | None] = mapped_column(String(64))
    rotated_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    last_used_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UtcDateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    # Shown to the user as "Edge on Windows, 10.1.2.3" so they recognise their devices.
    # Personal data: deleted with the session soon after it ends (see ops/cleanup.py).
    user_agent: Mapped[str | None] = mapped_column(String(USER_AGENT_MAX))
    ip_address: Mapped[str | None] = mapped_column(String(45))


class LoginThrottle(Base):
    """Failed sign-ins for one username from one client network (IPv4 /24, IPv6 /64).

    Keyed by name rather than user ID so unknown usernames are throttled the same way, and by
    network so an attacker elsewhere cannot lock the real user out of their own office. A row
    with network ADMIN_LOCK_NETWORK means the name is locked until an administrator unlocks it,
    which also applies to names without an account, so the lock reveals nothing.
    """

    __tablename__ = "auth_login_throttles"
    __table_args__ = (UniqueConstraint("username", "network"),)

    id: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    username: Mapped[str] = mapped_column(String(150))
    network: Mapped[str] = mapped_column(String(64))
    failures: Mapped[int] = mapped_column(Integer, default=0)
    lock_cycles: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(UtcDateTime)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, index=True)


class PasswordLink(Base):
    """A one-time set-password link. Only the SHA-256 of the token is stored."""

    __tablename__ = "auth_password_links"

    id: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("auth_users.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime)
    expires_at: Mapped[datetime] = mapped_column(UtcDateTime)
    used_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
