"""Authentication rules: login, refresh rotation, logout and password change."""

import secrets
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from app.platform.audit import (
    AuditEvent,
    AuditOutcome,
    AuditRecorder,
    AuditValue,
    NullAuditRecorder,
)
from app.platform.auth import passwords, tokens
from app.platform.auth.constants import (
    AuthAuditActions,
    AuthConfigErrors,
    AuthErrorCodes,
    AuthErrorMessages,
    AuthLogEvents,
)
from app.platform.auth.models import USER_AGENT_MAX, AuthSession, Role, User
from app.platform.auth.repository import AuthRepository
from app.platform.auth.throttle import SignInThrottle
from app.platform.database import utcnow
from app.platform.errors import AppError
from app.platform.logging import get_logger
from app.platform.rate_limit import ip_or_none, network_of
from app.platform.settings import AuthSettings, PlatformSettings

Clock = Callable[[], datetime]


class AuthConfigError(Exception):
    pass


@dataclass(frozen=True)
class CookieNames:
    access: str
    refresh: str
    csrf: str


@dataclass
class AuthRuntime:
    """Process-wide auth configuration, built once at startup."""

    settings: AuthSettings
    secret: str
    cookies: CookieNames
    clock: Clock = utcnow

    @classmethod
    def from_settings(cls, platform: PlatformSettings) -> "AuthRuntime":
        auth = platform.auth
        if auth.secret_key is not None:
            secret = auth.secret_key.get_secret_value()
        elif platform.environment == "production":
            raise AuthConfigError(AuthConfigErrors.SECRET_REQUIRED)
        else:
            # Sessions will not survive a restart and differ per worker; fine for development.
            secret = secrets.token_urlsafe(48)
            get_logger().warning(AuthLogEvents.EPHEMERAL_SECRET)
        prefix = platform.short_name
        names = CookieNames(f"{prefix}_access", f"{prefix}_refresh", f"{prefix}_csrf")
        return cls(settings=auth, secret=secret, cookies=names)

    @property
    def session_lifetime(self) -> timedelta:
        return timedelta(hours=self.settings.session_absolute_hours)


@dataclass(frozen=True)
class SessionTokens:
    access: str
    refresh: str
    csrf: str


@dataclass(frozen=True)
class Principal:
    user_id: int
    username: str
    display_name: str
    email: str | None
    role: Role
    must_change_password: bool
    session_id: str
    # When the session ends if unused (from its last refresh), and at the latest (from sign-in).
    idle_expires_at: datetime
    expires_at: datetime
    # The user's display preferences as stored JSON (see auth/preferences.py); None for defaults.
    preferences: str | None = None


def _invalid_credentials() -> AppError:
    return AppError(401, AuthErrorMessages.INVALID_CREDENTIALS, AuthErrorCodes.INVALID_CREDENTIALS)


def _unauthenticated(code: str = AuthErrorCodes.NOT_AUTHENTICATED) -> AppError:
    message = {
        AuthErrorCodes.ACCESS_TOKEN_EXPIRED: AuthErrorMessages.ACCESS_TOKEN_EXPIRED,
        AuthErrorCodes.SESSION_EXPIRED: AuthErrorMessages.SESSION_EXPIRED,
    }.get(code, AuthErrorMessages.NOT_AUTHENTICATED)
    return AppError(401, message, code)


def _principal(
    user: User, session_id: str, idle_expires_at: datetime, expires_at: datetime
) -> Principal:
    return Principal(
        user_id=user.id,
        username=user.username,
        display_name=user.display_name,
        email=user.email,
        role=Role(user.role),
        must_change_password=user.must_change_password,
        session_id=session_id,
        idle_expires_at=idle_expires_at,
        expires_at=expires_at,
        preferences=user.preferences,
    )


def normalize_username(username: str) -> str:
    return username.strip().lower()


def _printable_prefix(value: str | None, limit: int) -> str | None:
    """Browser text from a header, without control characters, for display only.

    Cut to `limit` UTF-8 bytes, not characters, so it fits byte-sized columns (Oracle's default).
    """
    if not value:
        return None
    cleaned = "".join(ch for ch in value if ch.isprintable())
    cut = cleaned.encode()[:limit].decode(errors="ignore").strip()
    return cut or None


class AuthService:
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

    def _audit(
        self,
        action: str,
        user: User | None,
        outcome: AuditOutcome = "success",
        **details: AuditValue,
    ) -> None:
        event = AuditEvent(
            action=action,
            actor_id=user.id if user is not None else None,
            actor_username=user.username if user is not None else None,
            outcome=outcome,
            details=details,
        )
        self.audit.record(self.repo.session, event)

    def login(
        self,
        username: str,
        password: str,
        client_ip: str = "unknown",
        user_agent: str | None = None,
        gate: Callable[[Role], None] | None = None,
    ) -> tuple[Principal, SessionTokens]:
        """`gate` may refuse a correct sign-in by role (maintenance) before a session exists."""
        now = self.runtime.clock()
        normalized = normalize_username(username)[:150]
        network = network_of(client_ip)
        throttle = SignInThrottle(self.repo, self.runtime.settings, self._audit)
        throttle.refuse_if_locked(normalized, network, password, now)
        user = self.repo.user_by_username(normalized)
        if user is None or not user.is_active:
            passwords.burn_verification(password)
            # The attempted name is kept for investigating guessing; the account may not exist.
            self._audit(
                AuthAuditActions.LOGIN,
                None,
                "failure",
                reason="unknown_or_inactive",
                username=normalized,
            )
            throttle.record_failure(normalized, network, None, now)
            raise _invalid_credentials()
        if not passwords.verify_password(user.password_hash, password):
            self._audit(AuthAuditActions.LOGIN, user, "failure", reason="wrong_password")
            throttle.record_failure(normalized, network, user, now)
            raise _invalid_credentials()
        if gate is not None:
            self._apply_gate(gate, user)
        if passwords.needs_rehash(user.password_hash):
            self.repo.set_password(
                user.id, passwords.hash_password(password), must_change=user.must_change_password
            )
        self.repo.record_successful_login(user.id, now)
        self.repo.clear_throttles(normalized, network)
        session_id, refresh = self._open_session(user.id, now, client_ip, user_agent)
        self._audit(AuthAuditActions.LOGIN, user)
        self.repo.commit()
        self.log.info(AuthLogEvents.LOGIN_SUCCEEDED, user_id=user.id)
        principal = _principal(
            user, session_id, now + self._idle, now + self.runtime.session_lifetime
        )
        return principal, self._tokens(user.id, session_id, refresh, now)

    def _apply_gate(self, gate: Callable[[Role], None], user: User) -> None:
        try:
            gate(Role(user.role))
        except AppError:
            # A correct password was given, so record it like any other sign-in attempt.
            self._audit(AuthAuditActions.LOGIN, user, "failure", reason="maintenance")
            self.repo.commit()
            self.log.info(AuthLogEvents.LOGIN_FAILED, reason="maintenance", user_id=user.id)
            raise

    def _open_session(
        self, user_id: int, now: datetime, client_ip: str, user_agent: str | None
    ) -> tuple[str, str]:
        session_id = tokens.new_session_id()
        refresh = tokens.new_refresh_token(session_id)
        self.repo.add(
            AuthSession(
                id=session_id,
                user_id=user_id,
                refresh_hash=tokens.hash_token(refresh),
                created_at=now,
                last_used_at=now,
                expires_at=now + self.runtime.session_lifetime,
                user_agent=_printable_prefix(user_agent, USER_AGENT_MAX),
                ip_address=ip_or_none(client_ip),
            )
        )
        return session_id, refresh

    def refresh(
        self, refresh_token: str | None, csrf_header: str | None
    ) -> tuple[Principal, SessionTokens | None]:
        """Rotate the refresh token. Returns no tokens when another tab just rotated it."""
        now = self.runtime.clock()
        if not refresh_token:
            raise _unauthenticated()
        auth_session, user = self._session_for_refresh(refresh_token)
        self.verify_csrf(auth_session.id, csrf_header)

        if not user.is_active:
            self._revoke(auth_session.id, now)
            raise _unauthenticated()
        if self._expired(auth_session, now):
            self._revoke(auth_session.id, now)
            raise _unauthenticated(AuthErrorCodes.SESSION_EXPIRED)

        if tokens.tokens_match(auth_session.refresh_hash, refresh_token):
            new_refresh = tokens.new_refresh_token(auth_session.id)
            rotated = self.repo.rotate_refresh(
                auth_session.id, auth_session.refresh_hash, tokens.hash_token(new_refresh), now
            )
            self.repo.commit()
            # Either way the session was just used: this request or a concurrent one rotated it.
            principal = _principal(user, auth_session.id, now + self._idle, auth_session.expires_at)
            if not rotated:
                # A concurrent request rotated it first; the browser already holds its cookies.
                return principal, None
            return principal, self._tokens(user.id, auth_session.id, new_refresh, now)

        if tokens.tokens_match(auth_session.previous_refresh_hash, refresh_token):
            grace = timedelta(seconds=self.runtime.settings.refresh_grace_seconds)
            if auth_session.rotated_at is not None and now - auth_session.rotated_at <= grace:
                return self._session_principal(user, auth_session), None
            # An old token reappeared after the grace window: assume it was stolen.
            self._audit(AuthAuditActions.REFRESH_REUSE, user, "failure")
            self._revoke(auth_session.id, now)
            self.log.warning(AuthLogEvents.REFRESH_REUSE_DETECTED, user_id=user.id)
        raise _unauthenticated()

    def _session_for_refresh(self, refresh_token: str) -> tuple[AuthSession, User]:
        session_id = tokens.refresh_session_id(refresh_token)
        found = self.repo.session_with_user(session_id) if session_id else None
        if found is None or found[0].revoked_at is not None:
            raise _unauthenticated()
        return found

    @property
    def _idle(self) -> timedelta:
        return timedelta(minutes=self.runtime.settings.session_idle_minutes)

    def _session_principal(self, user: User, auth_session: AuthSession) -> Principal:
        idle_expires_at = auth_session.last_used_at + self._idle
        return _principal(user, auth_session.id, idle_expires_at, auth_session.expires_at)

    def _expired(self, auth_session: AuthSession, now: datetime) -> bool:
        return now >= auth_session.expires_at or now - auth_session.last_used_at > self._idle

    def _revoke(self, session_id: str, now: datetime) -> None:
        self.repo.revoke_session(session_id, now)
        self.repo.commit()

    def logout(self, refresh_token: str | None, csrf_header: str | None) -> None:
        """Idempotent: an unknown or already revoked session is simply signed out."""
        session_id = tokens.refresh_session_id(refresh_token) if refresh_token else None
        found = self.repo.session_with_user(session_id) if session_id else None
        if found is None or not tokens.tokens_match(found[0].refresh_hash, refresh_token or ""):
            return
        self.verify_csrf(found[0].id, csrf_header)
        self._audit(AuthAuditActions.LOGOUT, found[1])
        self._revoke(found[0].id, self.runtime.clock())
        self.log.info(AuthLogEvents.LOGGED_OUT, user_id=found[1].id)

    def authenticate(self, access_token: str | None) -> Principal:
        if not access_token:
            raise _unauthenticated()
        now = self.runtime.clock()
        try:
            claims = tokens.decode_access(self.runtime.secret, access_token, now)
        except tokens.TokenExpired:
            raise _unauthenticated(AuthErrorCodes.ACCESS_TOKEN_EXPIRED) from None
        except tokens.TokenInvalid:
            raise _unauthenticated() from None
        found = self.repo.session_with_user(claims.session_id)
        if found is None:
            raise _unauthenticated()
        auth_session, user = found
        # Checked on every request so revocation, deactivation and role changes apply at once.
        if (
            auth_session.user_id != claims.user_id
            or auth_session.revoked_at is not None
            or not user.is_active
        ):
            raise _unauthenticated()
        # The idle limit can be shorter than an access token's life, so it is checked here too.
        if self._expired(auth_session, now):
            raise _unauthenticated(AuthErrorCodes.SESSION_EXPIRED)
        return self._session_principal(user, auth_session)

    def verify_csrf(self, session_id: str, header: str | None) -> None:
        expected = tokens.csrf_token(self.runtime.secret, session_id)
        if not header or not secrets.compare_digest(expected, header):
            raise AppError(403, AuthErrorMessages.CSRF_FAILED, AuthErrorCodes.CSRF_FAILED)

    def change_password(self, principal: Principal, current: str, new: str) -> Principal:
        found = self.repo.session_with_user(principal.session_id)
        if found is None:
            raise _unauthenticated()
        auth_session, user = found
        if not passwords.verify_password(user.password_hash, current):
            raise AppError(
                400, AuthErrorMessages.WRONG_CURRENT_PASSWORD, AuthErrorCodes.WRONG_CURRENT_PASSWORD
            )
        min_length = self.runtime.settings.password_min_length
        if len(new) < min_length:
            message = AuthErrorMessages.PASSWORD_TOO_SHORT.format(min_length=min_length)
            raise AppError(400, message, AuthErrorCodes.PASSWORD_POLICY)
        if new == current:
            raise AppError(
                400, AuthErrorMessages.PASSWORD_UNCHANGED, AuthErrorCodes.PASSWORD_POLICY
            )
        now = self.runtime.clock()
        self.repo.set_password(user.id, passwords.hash_password(new), must_change=False)
        # Other devices may hold a session opened with the old password.
        self.repo.revoke_other_sessions(user.id, principal.session_id, now)
        self.repo.delete_unused_links(user.id)
        self._audit(AuthAuditActions.PASSWORD_CHANGED, user)
        self.repo.commit()
        self.log.info(AuthLogEvents.PASSWORD_CHANGED, user_id=user.id)
        # The bulk update above also synchronized this loaded user object.
        return self._session_principal(user, auth_session)

    def _tokens(self, user_id: int, session_id: str, refresh: str, now: datetime) -> SessionTokens:
        ttl = timedelta(minutes=self.runtime.settings.access_token_minutes)
        return SessionTokens(
            access=tokens.encode_access(self.runtime.secret, user_id, session_id, now, ttl),
            refresh=refresh,
            csrf=tokens.csrf_token(self.runtime.secret, session_id),
        )
