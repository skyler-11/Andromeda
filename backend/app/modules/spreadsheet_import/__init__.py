"""Spreadsheet import: features let users add many records at once from an Excel workbook.

Enable with APP_MODULES=spreadsheet_import. Features describe their imports with
`Registrar.add_spreadsheet_import` (see app/platform/imports.py); when this module is disabled
those descriptions are ignored and no import routes exist.
"""

import threading

from app.modules.spreadsheet_import.constants import (
    MODULE_NAME,
    MULTIPART_OVERHEAD_BYTES,
    PARSE_SLOTS,
    ROUTE_PREFIX,
)
from app.modules.spreadsheet_import.routes import router
from app.modules.spreadsheet_import.service import ImportRuntime
from app.modules.spreadsheet_import.settings import SpreadsheetImportSettings
from app.modules.spreadsheet_import.workbook import Limits
from app.platform.modules import ModuleSpec, Registrar


def register(registrar: Registrar, settings: SpreadsheetImportSettings) -> None:
    registrar.app.state.spreadsheet_import = ImportRuntime(
        limits=Limits(
            max_file_bytes=settings.max_file_bytes,
            max_unpacked_bytes=settings.max_unpacked_bytes,
            max_rows=settings.max_rows,
        ),
        slots=threading.BoundedSemaphore(PARSE_SLOTS),
    )
    registrar.include_router(router)
    registrar.allow_body_size(
        f"{ROUTE_PREFIX}/", settings.max_file_bytes + MULTIPART_OVERHEAD_BYTES
    )


SPREADSHEET_IMPORT = ModuleSpec(
    name=MODULE_NAME, register=register, settings_cls=SpreadsheetImportSettings
)
