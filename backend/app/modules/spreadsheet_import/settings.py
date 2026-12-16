from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.platform.settings import ENV_FILES


class SpreadsheetImportSettings(BaseSettings):
    """Loaded only when the module is enabled (APP_MODULES=spreadsheet_import)."""

    model_config = SettingsConfigDict(
        env_prefix="SPREADSHEET_IMPORT_", env_file=ENV_FILES, extra="ignore", env_ignore_empty=True
    )

    max_file_bytes: int = Field(default=5 * 1024 * 1024, ge=10 * 1024, le=50 * 1024 * 1024)
    max_rows: int = Field(default=5000, ge=1, le=50_000)
    # Workbooks are compressed; this caps what one may expand to, against "zip bombs".
    max_unpacked_bytes: int = Field(
        default=100 * 1024 * 1024, ge=1024 * 1024, le=1024 * 1024 * 1024
    )
