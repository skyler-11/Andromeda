"""Per-user display preferences, saved on the account so they follow the user between devices.

The backend checks only the shape. The frontend owns the palette: it maps accent names to
colours and falls back to its default for a name it does not know, so palettes can change
without a migration.
"""

import json
from typing import Literal

from pydantic import Field, ValidationError

from app.platform.responses import ApiModel


class UserPreferences(ApiModel):
    theme: Literal["light", "dark", "system"] = "system"
    # A palette name from the frontend, "custom" for `custom_accent`, or None for the brand default.
    accent: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,30}$")
    # Used when accent is "custom"; the frontend adjusts it for contrast.
    custom_accent: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    layout: Literal["sidebar", "top"] = "sidebar"
    # Row height and spacing of lists and tables.
    density: Literal["comfortable", "compact"] = "comfortable"


def read_preferences(raw: str | None) -> UserPreferences:
    """Stored preferences, or the defaults when none are stored or they no longer validate."""
    if not raw:
        return UserPreferences()
    try:
        return UserPreferences.model_validate(json.loads(raw))
    except (ValueError, ValidationError):
        return UserPreferences()


def dump_preferences(preferences: UserPreferences) -> str:
    return preferences.model_dump_json(by_alias=True)
