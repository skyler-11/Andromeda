import re
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

from app.platform.constants import SettingsErrors, TlsErrors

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
    session_idle_minutes: int = Field(default=10, ge=5)
    session_absolute_hours: int = Field(default=168, ge=1)
    refresh_grace_seconds: int = Field(default=30, ge=0, le=300)
    password_min_length: int = Field(default=12, ge=8, le=128)
    cookie_secure: bool = True
    cookie_samesite: Literal["strict", "lax"] = "strict"
    cookie_path: str = "/"
    # Progressive lockout per username and client network: after `lockout_threshold` failures
    # the pair is locked for `lockout_minutes`, doubling each cycle up to `lockout_max_minutes`.
    # After `lockout_admin_after_cycles` cycles the account needs an administrator to unlock it
    # (0 turns that off). A threshold of 0 turns lockout off entirely.
    lockout_threshold: int = Field(default=5, ge=0)
    lockout_minutes: int = Field(default=1, ge=1)
    lockout_max_minutes: int = Field(default=30, ge=1)
    lockout_admin_after_cycles: int = Field(default=5, ge=0)
    # Per-minute limits for authentication endpoints (applied only when rate limiting is on).
    login_rate_per_minute: int = Field(default=10, ge=1)
    login_user_rate_per_minute: int = Field(default=5, ge=1)
    sensitive_rate_per_minute: int = Field(default=30, ge=1)
    # How long an emailed set-password link stays valid.
    password_link_hours: int = Field(default=24, ge=1, le=168)


class DatabaseSettings(BaseSettings):
    """Connection pool, SQLite and Oracle driver options for `APP_DATABASE_URL`."""

    model_config = SettingsConfigDict(
        env_prefix="APP_DB_", env_file=ENV_FILES, extra="ignore", env_ignore_empty=True
    )

    # Connections kept open, and extra ones opened briefly under load. A request waits up to
    # `pool_timeout_seconds` for a free connection, then gets 503 DATABASE_UNAVAILABLE.
    pool_size: int = Field(default=10, ge=1, le=200)
    max_overflow: int = Field(default=0, ge=0, le=200)
    pool_timeout_seconds: int = Field(default=30, ge=1, le=600)
    # Reopen connections older than this, before firewalls or the server drop idle ones.
    # 0 keeps connections until they fail the pre-use check.
    pool_recycle_seconds: int = Field(default=1800, ge=0)
    # How long a SQLite write waits for another writer before failing.
    sqlite_busy_timeout_ms: int = Field(default=5000, ge=0, le=60_000)
    # Oracle thick mode needs Oracle Instant Client; it is required, for example, when the
    # server enforces Native Network Encryption. The client is searched for in
    # `oracle_client_dir`, then ORACLE_HOME and PATH.
    oracle_thick_mode: bool = False
    oracle_client_dir: Path | None = None

    @field_validator("oracle_client_dir", mode="before")
    @classmethod
    def _blank_dir_is_unset(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value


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
    # Also write logs to <log_dir>/<short_name>.log (JSON, rotated by size), relative to the
    # working directory. Set it blank for console only.
    log_dir: Path | None = Path("logs")
    log_file_max_mb: int = Field(default=10, ge=1, le=1024)
    log_file_backups: int = Field(default=10, ge=1, le=100)
    # One `http_request` line per API request (method, route, status, time, user).
    access_log: bool = True
    modules: Annotated[list[str], NoDecode] = Field(default_factory=list)
    # Optional built frontend, served by this process directly or behind a reverse proxy.
    # Unset by default; the Windows bundle sets this to its static folder.
    static_dir: Path | None = None
    # Outbound TLS (SSO, mail, webhooks): a PEM CA bundle such as certs/ca.cer, or the system
    # trust store when unset. Verification may only be switched off outside production.
    ca_bundle: Path | None = None
    tls_verify: bool = True
    # Request limits, checked before the body is read.
    max_body_bytes: int = Field(default=1_048_576, ge=1024)
    max_url_length: int = Field(default=4096, ge=256)
    # Per-client limit for API requests, per minute. Production refuses to start with it off.
    rate_limit_enabled: bool = True
    rate_limit_per_minute: int = Field(default=300, ge=1)
    # Browser error and Web Vitals reports per client address (many users may share one proxy).
    telemetry_rate_per_minute: int = Field(default=120, ge=1)
    # Public address users open, e.g. https://myapp.example.com; needed for emailed links.
    public_url: str | None = None
    # Requests slower than this are logged as warnings.
    slow_request_ms: int = Field(default=1000, ge=1)
    # Apdex: requests up to T count as satisfied, up to 4T as tolerating.
    apdex_threshold_ms: int = Field(default=500, ge=10)
    # The monitor samples the runtime, runs due health checks and applies alert rules.
    monitor_interval_seconds: int = Field(default=15, ge=5, le=300)
    # Alert emails go to these addresses (comma-separated) through the email module.
    alert_emails: Annotated[list[str], NoDecode] = Field(default_factory=list)
    alert_memory_mb: int = Field(default=1024, ge=64)
    # Scheduled SQLite backups (ignored for other databases). The folder defaults to a
    # `backups` folder next to the database file. `backup_keep` applies to scheduled and to
    # on-request backups separately.
    backup_enabled: bool = True
    backup_dir: Path | None = None
    backup_interval_hours: int = Field(default=24, ge=1)
    backup_keep: int = Field(default=14, ge=1)
    auth: AuthSettings = Field(default_factory=AuthSettings)
    db: DatabaseSettings = Field(default_factory=DatabaseSettings)

    @field_validator("static_dir", "ca_bundle", "backup_dir", "log_dir", mode="before")
    @classmethod
    def _blank_path_is_unset(cls, value: object) -> object:
        # An empty value must not become Path("."), which would expose the working directory.
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("public_url", mode="before")
    @classmethod
    def _normalize_public_url(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip().rstrip("/")
            if not value:
                return None
            if not value.startswith(("https://", "http://")):
                raise ValueError(SettingsErrors.PUBLIC_URL_SCHEME)
        return value

    @model_validator(mode="after")
    def _check_oracle_options(self) -> Self:
        if self.db.oracle_thick_mode and not self.database_url.startswith("oracle"):
            raise ValueError(SettingsErrors.THICK_MODE_NOT_ORACLE)
        return self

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

    @field_validator("alert_emails", mode="after")
    @classmethod
    def _check_alert_emails(cls, value: list[str]) -> list[str]:
        for address in value:
            if not re.fullmatch(r"[^@\s<>,;\"']+@[^@\s<>,;\"']+\.[^@\s<>,;\"']+", address):
                raise ValueError(SettingsErrors.ALERT_EMAIL)
        return value

    @field_validator("modules", "alert_emails", mode="before")
    @classmethod
    def _split_modules(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value
