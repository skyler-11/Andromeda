from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class PlatformSettings(BaseSettings):
    """Platform-wide settings. Optional modules define their own settings classes."""

    model_config = SettingsConfigDict(env_prefix="APP_", env_file=".env", extra="ignore")

    name: str = "Andromeda"
    short_name: str = "andromeda"
    environment: Literal["development", "test", "production"] = "development"
    version: str = "0.1.0"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./data/app.db"
    log_level: str = "INFO"
    log_json: bool = True
    modules: Annotated[list[str], NoDecode] = Field(default_factory=list)

    @field_validator("modules", mode="before")
    @classmethod
    def _split_modules(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value
