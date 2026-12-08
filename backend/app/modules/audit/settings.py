from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.platform.settings import ENV_FILES


class AuditSettings(BaseSettings):
    """Loaded only when the audit module is enabled (APP_MODULES=audit)."""

    model_config = SettingsConfigDict(env_prefix="AUDIT_", env_file=ENV_FILES, extra="ignore")

    # Events older than this are deleted once a day; 0 keeps them forever.
    retention_days: int = Field(default=365, ge=0, le=36_500)
