"""Request and response schemas for authentication endpoints."""

import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator
from pydantic_core import PydanticCustomError

from app.platform.auth.constants import (
    BULK_MAX_USERS,
    DELETED_USERNAME_PATTERN,
    AuthErrorMessages,
)
from app.platform.auth.models import AuthSession, Role, User
from app.platform.auth.preferences import UserPreferences, read_preferences
from app.platform.auth.service import Principal
from app.platform.auth.tokens import session_handle
from app.platform.responses import ApiModel

# Generous upper bounds stop oversized inputs from reaching the password hasher.
_MAX_PASSWORD = 1024
PASSWORD_CHOICE_ERROR = "Provide either a temporary password or ask for an emailed link, not both"  # noqa: S105
CONTROL_CHARACTER_ERROR = "Must not contain control characters"
CONTROL_CHARACTER_TYPE = "control_characters"
# Names reach emails, logs and the audit trail, so line breaks and other control characters are
# refused rather than stripped.
_CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f-\x9f\u2028\u2029]")


def _printable(value: str | None) -> str | None:
    if value is not None and _CONTROL_CHARACTERS.search(value):
        # A distinct error type lets the frontend show this on the field it belongs to.
        raise PydanticCustomError(CONTROL_CHARACTER_TYPE, CONTROL_CHARACTER_ERROR)
    return value


class LoginRequest(ApiModel):
    username: str = Field(min_length=1, max_length=150)
    password: str = Field(min_length=1, max_length=_MAX_PASSWORD)


class ChangePasswordRequest(ApiModel):
    current_password: str = Field(min_length=1, max_length=_MAX_PASSWORD)
    new_password: str = Field(min_length=1, max_length=_MAX_PASSWORD)


class SessionTimes(ApiModel):
    """When the current session ends: `idleExpiresAt` if unused (a refresh moves it), and
    `expiresAt` at the latest, from sign-in. It ends at whichever comes first."""

    idle_expires_at: datetime
    expires_at: datetime


class CurrentUser(ApiModel):
    id: int
    username: str
    display_name: str
    email: str | None
    role: Role
    must_change_password: bool
    preferences: UserPreferences
    session: SessionTimes

    @classmethod
    def of(cls, principal: Principal) -> "CurrentUser":
        return cls(
            id=principal.user_id,
            username=principal.username,
            display_name=principal.display_name,
            email=principal.email,
            role=principal.role,
            must_change_password=principal.must_change_password,
            preferences=read_preferences(principal.preferences),
            session=SessionTimes(
                idle_expires_at=principal.idle_expires_at, expires_at=principal.expires_at
            ),
        )


class ManagedUser(ApiModel):
    id: int
    username: str
    display_name: str
    email: str | None
    role: Role
    is_active: bool
    must_change_password: bool
    locked_until: datetime | None
    requires_unlock: bool
    last_login_at: datetime | None
    created_at: datetime

    @classmethod
    def of(cls, user: User) -> "ManagedUser":
        return cls(
            id=user.id,
            username=user.username,
            display_name=user.display_name,
            email=user.email,
            role=Role(user.role),
            is_active=user.is_active,
            must_change_password=user.must_change_password,
            locked_until=user.locked_until,
            requires_unlock=user.lock_requires_admin,
            last_login_at=user.last_login_at,
            created_at=user.created_at,
        )


class ManagedUserPage(ApiModel):
    items: list[ManagedUser]
    page: int
    page_size: int
    total: int
    total_pages: int


class CreateUserRequest(ApiModel):
    username: str = Field(min_length=1, max_length=150)
    display_name: str = Field(min_length=1, max_length=200)
    email: str | None = Field(default=None, max_length=320)
    role: Role = Role.USER
    # Exactly one: a temporary password typed by the administrator, or an emailed one-time link.
    temporary_password: str | None = Field(default=None, min_length=1, max_length=_MAX_PASSWORD)
    send_setup_link: bool = False

    @model_validator(mode="after")
    def one_way_to_set_the_password(self) -> "CreateUserRequest":
        if (self.temporary_password is None) == (not self.send_setup_link):
            raise ValueError(PASSWORD_CHOICE_ERROR)
        return self

    @field_validator("username", "display_name", mode="before")
    @classmethod
    def strip_required_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("username")
    @classmethod
    def normalize_user_name(cls, value: str) -> str:
        lowered = value.lower()
        # Anonymised accounts are renamed to this form; a real account must never hold it.
        if re.fullmatch(DELETED_USERNAME_PATTERN, lowered):
            raise ValueError(AuthErrorMessages.USERNAME_RESERVED)
        return lowered

    @field_validator("username", "display_name", "email", mode="after")
    @classmethod
    def no_control_characters(cls, value: str | None) -> str | None:
        return _printable(value)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        return value.strip() or None if isinstance(value, str) else value


class UpdateManagedUserRequest(ApiModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=200)
    email: str | None = Field(default=None, max_length=320)
    role: Role | None = None
    is_active: bool | None = None

    @field_validator("display_name", mode="before")
    @classmethod
    def strip_display_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("display_name", "email", mode="after")
    @classmethod
    def no_control_characters(cls, value: str | None) -> str | None:
        return _printable(value)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        return value.strip() or None if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_changes(self) -> "UpdateManagedUserRequest":
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        if any(
            field in self.model_fields_set and getattr(self, field) is None
            for field in ("display_name", "role", "is_active")
        ):
            raise ValueError("A required account field cannot be null")
        return self


class ResetPasswordRequest(ApiModel):
    temporary_password: str | None = Field(default=None, min_length=1, max_length=_MAX_PASSWORD)
    send_link: bool = False

    @model_validator(mode="after")
    def one_way_to_reset(self) -> "ResetPasswordRequest":
        if (self.temporary_password is None) == (not self.send_link):
            raise ValueError(PASSWORD_CHOICE_ERROR)
        return self


class PasswordLinkRequest(ApiModel):
    token: str = Field(min_length=20, max_length=200)


class CompletePasswordLinkRequest(ApiModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=1, max_length=_MAX_PASSWORD)


class PasswordLinkInfo(ApiModel):
    username: str
    display_name: str


class SessionInfo(ApiModel):
    # A public handle, not the internal session ID.
    id: str
    created_at: datetime
    last_used_at: datetime
    expires_at: datetime
    # The raw User-Agent header (up to 300 characters); the frontend turns it into a label.
    user_agent: str | None
    ip_address: str | None
    # True for the session making this request.
    current: bool

    @classmethod
    def of(cls, session: AuthSession, current_session_id: str | None) -> "SessionInfo":
        return cls(
            id=session_handle(session.id),
            created_at=session.created_at,
            last_used_at=session.last_used_at,
            expires_at=session.expires_at,
            user_agent=session.user_agent,
            ip_address=session.ip_address,
            current=session.id == current_session_id,
        )


class RevokedSessions(ApiModel):
    count: int


DeleteOutcome = Literal["deleted", "anonymised"]
BulkAction = Literal["activate", "deactivate", "revokeSessions", "delete"]
# `unchanged`: activate or deactivate found the account already in that state.
BulkOutcome = Literal["activated", "deactivated", "unchanged", "revoked", "deleted", "anonymised"]


class DeletedUser(ApiModel):
    """`deleted`: the row is gone. `anonymised`: kept as a nameless, inactive placeholder."""

    outcome: DeleteOutcome


class BulkUserRequest(ApiModel):
    action: BulkAction
    user_ids: list[Annotated[int, Field(ge=1)]] = Field(min_length=1, max_length=BULK_MAX_USERS)

    @field_validator("user_ids")
    @classmethod
    def unique_ids(cls, value: list[int]) -> list[int]:
        if len(set(value)) != len(value):
            raise ValueError(AuthErrorMessages.DUPLICATE_IDS)
        return value


class BulkUserResult(ApiModel):
    user_id: int
    ok: bool
    # Set when `ok`.
    outcome: BulkOutcome | None = None
    # Set when not `ok`: the error code and message the single-user route would return.
    code: str | None = None
    message: str | None = None


class BulkUserResponse(ApiModel):
    results: list[BulkUserResult]
    succeeded: int
    failed: int
