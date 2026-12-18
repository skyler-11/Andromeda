"""Spreadsheet import module text and limits. Keep user-facing strings here, not inline."""

from enum import StrEnum
from typing import Final

MODULE_NAME: Final = "spreadsheet_import"
ROUTE_PREFIX: Final = "/imports"
XLSX_MEDIA_TYPE: Final = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
# Room for the multipart boundaries and form fields around the file (the same margin DIANA uses).
MULTIPART_OVERHEAD_BYTES: Final = 1024 * 1024
# Workbooks are parsed a few at a time, so a burst of uploads cannot occupy every worker thread.
PARSE_SLOTS: Final = 2
PARSE_WAIT_SECONDS: Final = 30
# A real workbook has a few dozen parts; far more suggests a crafted file.
MAX_ZIP_ENTRIES: Final = 2000
FILE_NAME_MAX: Final = 200
KEY_PATTERN: Final = r"^[a-z0-9][a-z0-9-]{0,49}$"
OPERATION_ID_PATTERN: Final = r"^[a-f0-9]{32}$"
SHA256_PATTERN: Final = r"^[0-9a-f]{64}$"


class Rejection(StrEnum):
    """Why an uploaded file was refused, before any row was checked."""

    EMPTY = "empty"
    TOO_LARGE = "too_large"
    NOT_XLSX = "not_xlsx"
    LEGACY_OR_PROTECTED = "legacy_or_protected"
    MACROS = "macros"
    UNREADABLE = "unreadable"
    NO_SHEET = "no_sheet"
    NO_HEADER = "no_header"
    MISSING_COLUMNS = "missing_columns"
    DUPLICATE_COLUMNS = "duplicate_columns"
    NO_ROWS = "no_rows"
    TOO_MANY_ROWS = "too_many_rows"


REJECTION_MESSAGES: Final[dict[Rejection, str]] = {
    Rejection.EMPTY: "The file is empty",
    Rejection.TOO_LARGE: "The file is larger than {limit}",
    Rejection.NOT_XLSX: "This is not an Excel workbook; save it as an Excel Workbook (.xlsx)",
    Rejection.LEGACY_OR_PROTECTED: (
        "Old .xls and password-protected workbooks cannot be read; save it as an Excel Workbook "
        "(.xlsx) without a password"
    ),
    Rejection.MACROS: (
        "Workbooks with macros cannot be imported; save it as an Excel Workbook (.xlsx)"
    ),
    Rejection.UNREADABLE: "The workbook could not be read; open it in Excel and save it again",
    Rejection.NO_SHEET: "The workbook has no visible sheet",
    Rejection.NO_HEADER: "The first sheet is empty; put the column headings in its first row",
    Rejection.MISSING_COLUMNS: "Columns missing from the first sheet: {columns}",
    Rejection.DUPLICATE_COLUMNS: "Columns that appear more than once: {columns}",
    Rejection.NO_ROWS: "The sheet has column headings but no rows below them",
    Rejection.TOO_MANY_ROWS: "The sheet has more than {limit} rows; split it into smaller files",
}


class ImportMessages:
    LISTED: Final = "Spreadsheet imports"
    FOUND: Final = "Spreadsheet import"
    PREVIEWED: Final = "Workbook checked"
    SAVED: Final = "Imported {saved} rows"


class ImportErrorMessages:
    NOT_FOUND: Final = "This import does not exist"
    FILE_CHANGED: Final = "The file changed since it was checked; check it again before importing"
    OPERATION_CONFLICT: Final = (
        "This import already finished with different inputs. Review a new upload."
    )
    HAS_PROBLEMS: Final = "Some rows have problems; fix them, or choose to skip them"
    NOTHING_TO_SAVE: Final = "No row can be imported; fix the problems and try again"
    BUSY: Final = "Other workbooks are being checked; try again in a moment"


class ImportErrorCodes:
    NOT_FOUND: Final = "IMPORT_NOT_FOUND"
    FILE_CHANGED: Final = "IMPORT_FILE_CHANGED"
    OPERATION_CONFLICT: Final = "IMPORT_OPERATION_CONFLICT"
    HAS_PROBLEMS: Final = "IMPORT_HAS_PROBLEMS"
    NOTHING_TO_SAVE: Final = "IMPORT_NOTHING_TO_SAVE"
    BUSY: Final = "IMPORT_BUSY"
    # One per Rejection, e.g. IMPORT_TOO_LARGE.
    FILE_REJECTED: Final = "IMPORT_{reason}"


class ImportText:
    REQUIRED: Final = "Required"
    PROBLEM_SEPARATOR: Final = "; "


class ImportAuditActions:
    """Stable audit action names; never rename."""

    SAVED: Final = "spreadsheet_import.saved"


AUDIT_TARGET: Final = "spreadsheet_import"


class ImportLogEvents:
    REJECTED: Final = "spreadsheet_import_rejected"
    UNREADABLE: Final = "spreadsheet_import_unreadable"
    SAVED: Final = "spreadsheet_import_saved"
