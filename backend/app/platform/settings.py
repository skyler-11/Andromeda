from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

from app.platform.constants import TlsErrors

# Later files win: secrets/app.env holds passwords and keys so .env can stay non-secret.
ENV_FILES = (".env", "secrets/app.env")


class AuthSettings(BaseSettings):
    """Login and session policy. A missing secret key is only tolerated outside production."""

    # Blank entries (as in .env.example) mean "use the default", not an empty secret.
    model_config = SettingsConfigDict(
        env_prefix="AUTH_", env_file=ENV_FILES, extra="ignore", env_ignore_empty=True
    )

    secret_key: SecretStr | None = Field(default=None, min_length=32)
    access_token_minutes: int = Field(default=15, ge=1, le=60)
    session_idle_minutes: int = Field(default=480, ge=5)
    session_absolute_hours: int = Field(default=168, ge=1)
    refresh_grace_seconds: int = Field(default=30, ge=0, le=300)
    lockout_threshold: int = Field(default=5, ge=0)
    lockout_minutes: int = Field(default=15, ge=1)
    password_min_length: int = Field(default=12, ge=8, le=128)
    cookie_secure: bool = True
    cookie_samesite: Literal["strict", "lax"] = "strict"
    cookie_path: str = "/"


class PlatformSettings(BaseSettings):
    """Platform-wide settings. Optional modules define their own settings classes."""

    model_config = SettingsConfigDict(env_prefix="APP_", env_file=ENV_FILES, extra="ignore")

    name: str = "Andromeda"
    short_name: str = Field(default="andromeda", pattern=r"^[a-z][a-z0-9_]{0,30}$")
    environment: Literal["development", "test", "production"] = "development"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./data/app.db"
    log_level: str = "INFO"
    log_json: bool = True
    modules: Annotated[list[str], NoDecode] = Field(default_factory=list)
    # Optional built frontend, served by this process directly or behind a reverse proxy.
    # Unset by default; the Windows bundle sets this to its static folder.
    static_dir: Path | None = None
    # Outbound TLS (SSO, mail, webhooks): a PEM CA bundle such as certs/ca.cer, or the system
    # trust store when unset. Verification may only be switched off outside production.
    ca_bundle: Path | None = None
    tls_verify: bool = True
    auth: AuthSettings = Field(default_factory=AuthSettings)

    @field_validator("static_dir", "ca_bundle", mode="before")
    @classmethod
    def _blank_path_is_unset(cls, value: object) -> object:
        # An empty value must not become Path("."), which would expose the working directory.
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @model_validator(mode="after")
    def _check_tls(self) -> Self:
        if not self.tls_verify and self.environment == "production":
            raise ValueError(TlsErrors.VERIFY_OFF_IN_PRODUCTION)
        if self.ca_bundle is not None:
            if not self.ca_bundle.is_file():
                raise ValueError(TlsErrors.BUNDLE_MISSING.format(path=self.ca_bundle))
            head = self.ca_bundle.read_bytes()[:4096]
            if b"-----BEGIN CERTIFICATE-----" not in head:
                raise ValueError(TlsErrors.BUNDLE_NOT_PEM.format(path=self.ca_bundle))
        return self

    @field_validator("modules", mode="before")
    @classmethod
    def _split_modules(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value
