"""Request and response schemas for authentication endpoints."""

from datetime import datetime

from pydantic import Field, field_validator, model_validator

from app.platform.auth.models import Role, User
from app.platform.auth.service import Principal
from app.platform.responses import ApiModel

# Generous upper bounds stop oversized inputs from reaching the password hasher.
_MAX_PASSWORD = 1024


class LoginRequest(ApiModel):
    username: str = Field(min_length=1, max_length=150)
    password: str = Field(min_length=1, max_length=_MAX_PASSWORD)


class ChangePasswordRequest(ApiModel):
    current_password: str = Field(min_length=1, max_length=_MAX_PASSWORD)
    new_password: str = Field(min_length=1, max_length=_MAX_PASSWORD)


class CurrentUser(ApiModel):
    id: int
    username: str
    display_name: str
    email: str | None
    role: Role
    must_change_password: bool

    @classmethod
    def of(cls, principal: Principal) -> "CurrentUser":
        return cls(
            id=principal.user_id,
            username=principal.username,
            display_name=principal.display_name,
            email=principal.email,
            role=principal.role,
            must_change_password=principal.must_change_password,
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
    temporary_password: str = Field(min_length=1, max_length=_MAX_PASSWORD)

    @field_validator("username", "display_name", mode="before")
    @classmethod
    def strip_required_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("username")
    @classmethod
    def normalize_user_name(cls, value: str) -> str:
        return value.lower()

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
    temporary_password: str = Field(min_length=1, max_length=_MAX_PASSWORD)
