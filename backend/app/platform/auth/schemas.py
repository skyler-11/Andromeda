"""Request and response schemas for authentication endpoints."""

from pydantic import Field

from app.platform.auth.models import Role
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
