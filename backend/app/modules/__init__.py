"""Catalog of optional modules available to this app.

Each module package exposes a `ModuleSpec`; add it here once it exists. Listing a module here does
not enable it: modules are enabled per deployment through `APP_MODULES`.
"""

from app.modules.audit import AUDIT
from app.modules.calendar import CALENDAR
from app.modules.email import EMAIL
from app.modules.spreadsheet_import import SPREADSHEET_IMPORT
from app.platform.modules import ModuleSpec

MODULE_CATALOG: tuple[ModuleSpec, ...] = (AUDIT, CALENDAR, EMAIL, SPREADSHEET_IMPORT)
