from typing import Literal, Self

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.modules.email.constants import EmailErrorMessages
from app.platform.settings import ENV_FILES


class EmailSettings(BaseSettings):
    """Loaded only when the email module is enabled (APP_MODULES=email).

    EMAIL_SMTP_PASSWORD belongs in secrets/app.env; the deploy scripts ask for it once.
    """

    model_config = SettingsConfigDict(
        env_prefix="EMAIL_", env_file=ENV_FILES, extra="ignore", env_ignore_empty=True
    )

    smtp_host: str = Field(min_length=1)
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_security: Literal["starttls", "ssl", "none"] = "starttls"
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    from_address: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    from_name: str | None = None
    timeout_seconds: int = Field(default=30, ge=1, le=300)
    max_attempts: int = Field(default=5, ge=1, le=20)
    poll_seconds: int = Field(default=15, ge=1, le=3600)

    @model_validator(mode="after")
    def _check_credentials(self) -> Self:
        if (self.smtp_username is None) != (self.smtp_password is None):
            raise ValueError(EmailErrorMessages.CREDENTIALS_PAIR)
        if self.smtp_username is not None and self.smtp_security == "none":
            raise ValueError(EmailErrorMessages.PLAINTEXT_LOGIN)
        return self
