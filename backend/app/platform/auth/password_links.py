"""One-time set-password links, emailed instead of typed temporary passwords.

The token travels only in the email and in the URL fragment (`/set-password#token=...`), so it
never reaches server logs or Referer headers. The database stores only its SHA-256.
"""

import hashlib
import secrets
from datetime import timedelta
from typing import Literal

from sqlalchemy import delete, select

from app.platform.audit import AuditEvent, AuditRecorder
from app.platform.auth import passwords
from app.platform.auth.constants import (
    AUDIT_TARGET_USER,
    AuthAuditActions,
    AuthErrorCodes,
    AuthErrorMessages,
    PasswordLinkText,
)
from app.platform.auth.models import PasswordLink, User
from app.platform.auth.repository import AuthRepository
from app.platform.auth.service import AuthRuntime
from app.platform.email import EmailMessage, EmailSender, NullEmailSender, compose
from app.platform.errors import AppError

Purpose = Literal["setup", "reset"]


def hash_link_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def links_available(email: EmailSender, public_url: str | None) -> bool:
    return public_url is not None and not isinstance(email, NullEmailSender)


class PasswordLinks:
    def __init__(
        self,
        repo: AuthRepository,
        runtime: AuthRuntime,
        audit: AuditRecorder,
        email: EmailSender,
        app_name: str,
        public_url: str | None,
    ) -> None:
        self.repo = repo
        self.runtime = runtime
        self.audit = audit
        self.email = email
        self.app_name = app_name
        self.public_url = public_url

    @property
    def available(self) -> bool:
        return links_available(self.email, self.public_url)

    def require_available(self, user_email: str | None) -> None:
        if not self.available:
            raise AppError(
                400, AuthErrorMessages.PASSWORD_LINK_UNAVAILABLE, AuthErrorCodes.LINK_UNAVAILABLE
            )
        if not user_email:
            raise AppError(400, AuthErrorMessages.EMAIL_REQUIRED, AuthErrorCodes.EMAIL_REQUIRED)

    def send(self, user: User, actor_id: int, actor_username: str, purpose: Purpose) -> None:
        """Queue the link email in the caller's transaction; earlier unused links stop working."""
        self.require_available(user.email)
        if user.email is None or self.public_url is None:  # narrowed by require_available
            raise AppError(
                400, AuthErrorMessages.PASSWORD_LINK_UNAVAILABLE, AuthErrorCodes.LINK_UNAVAILABLE
            )
        now = self.runtime.clock()
        session = self.repo.session
        session.execute(
            delete(PasswordLink).where(
                PasswordLink.user_id == user.id, PasswordLink.used_at.is_(None)
            )
        )
        token = secrets.token_urlsafe(32)
        hours = self.runtime.settings.password_link_hours
        session.add(
            PasswordLink(
                user_id=user.id,
                token_hash=hash_link_token(token),
                created_at=now,
                expires_at=now + timedelta(hours=hours),
            )
        )
        text = PasswordLinkText.SETUP if purpose == "setup" else PasswordLinkText.RESET
        body_text, body_html = compose(
            self.app_name,
            text.HEADING,
            [
                text.BODY.format(name=user.display_name, app=self.app_name),
                PasswordLinkText.EXPIRY.format(hours=hours, username=user.username),
                PasswordLinkText.IGNORE,
            ],
            (text.ACTION, f"{self.public_url}/set-password#token={token}"),
        )
        self.email.queue(
            session,
            EmailMessage(
                to=(user.email,),
                subject=text.SUBJECT.format(app=self.app_name),
                text=body_text,
                html=body_html,
            ),
        )
        self.audit.record(
            session,
            AuditEvent(
                action=AuthAuditActions.PASSWORD_LINK_SENT,
                actor_id=actor_id,
                actor_username=actor_username,
                target_type=AUDIT_TARGET_USER,
                target_id=str(user.id),
                details={"username": user.username, "purpose": purpose},
            ),
        )

    def _valid_link(self, token: str) -> tuple[PasswordLink, User]:
        now = self.runtime.clock()
        row = self.repo.session.execute(
            select(PasswordLink, User)
            .join(User, User.id == PasswordLink.user_id)
            .where(PasswordLink.token_hash == hash_link_token(token))
            .with_for_update()
        ).one_or_none()
        # One message for unknown, used, expired and inactive, so the page reveals nothing.
        if (
            row is None
            or row[0].used_at is not None
            or row[0].expires_at <= now
            or not row[1].is_active
        ):
            raise AppError(
                400, AuthErrorMessages.PASSWORD_LINK_INVALID, AuthErrorCodes.LINK_INVALID
            )
        return row[0], row[1]

    def inspect(self, token: str) -> User:
        return self._valid_link(token)[1]

    def complete(self, token: str, new_password: str) -> None:
        self.repo.begin_management_write()
        link, user = self._valid_link(token)
        min_length = self.runtime.settings.password_min_length
        if len(new_password) < min_length:
            raise AppError(
                400,
                AuthErrorMessages.PASSWORD_TOO_SHORT.format(min_length=min_length),
                AuthErrorCodes.PASSWORD_POLICY,
            )
        now = self.runtime.clock()
        self.repo.set_password(user.id, passwords.hash_password(new_password), must_change=False)
        self.repo.unlock_user(user.id, user.username)
        self.repo.revoke_user_sessions(user.id, now)
        link.used_at = now
        self.repo.session.execute(
            delete(PasswordLink).where(
                PasswordLink.user_id == user.id, PasswordLink.used_at.is_(None)
            )
        )
        self.audit.record(
            self.repo.session,
            AuditEvent(
                action=AuthAuditActions.PASSWORD_LINK_USED,
                actor_id=user.id,
                actor_username=user.username,
                target_type=AUDIT_TARGET_USER,
                target_id=str(user.id),
            ),
        )
        self.repo.commit()
