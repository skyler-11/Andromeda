"""Upload checks and reading of `.xlsx` workbooks.

The file's content decides everything: its name, extension and declared type are never trusted.
Checks run in order: not empty, size, real type from the first bytes, a safe zip structure (no
macros, bounded unpacked size), then the workbook itself. Formulas are never calculated: a
formula cell gives the value Excel last saved for it, or nothing.
"""

import io
import zipfile
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, time

from openpyxl import load_workbook

from app.modules.spreadsheet_import.constants import MAX_ZIP_ENTRIES, Rejection
from app.platform.imports import ImportColumn, ImportValue

_ZIP_MAGIC = b"PK\x03\x04"
# Old binary .xls files, and every password-protected workbook, use this container instead.
_OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_REQUIRED_PARTS = ("[Content_Types].xml", "xl/workbook.xml")
_MACRO_PART = "xl/vbaProject.bin"
_ENCRYPTED_FLAG = 0x1


class WorkbookRejected(Exception):
    def __init__(self, reason: Rejection, **details: str) -> None:
        super().__init__(reason.value)
        self.reason = reason
        self.details = details


@dataclass(frozen=True)
class Limits:
    max_file_bytes: int
    max_unpacked_bytes: int
    max_rows: int


@dataclass(frozen=True)
class SheetRow:
    # The row number Excel shows, so users can find it.
    number: int
    values: dict[str, ImportValue]


@dataclass(frozen=True)
class Sheet:
    name: str
    rows: list[SheetRow]
    # Headings that match no column; their cells are not imported.
    ignored_headers: list[str] = field(default_factory=list)


def check_file(data: bytes, limits: Limits) -> None:
    if not data:
        raise WorkbookRejected(Rejection.EMPTY)
    if len(data) > limits.max_file_bytes:
        raise WorkbookRejected(Rejection.TOO_LARGE)
    if data.startswith(_OLE_MAGIC):
        raise WorkbookRejected(Rejection.LEGACY_OR_PROTECTED)
    if not data.startswith(_ZIP_MAGIC):
        raise WorkbookRejected(Rejection.NOT_XLSX)
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
    except (zipfile.BadZipFile, ValueError):
        raise WorkbookRejected(Rejection.UNREADABLE) from None
    names = {entry.filename for entry in entries}
    if not all(part in names for part in _REQUIRED_PARTS):
        raise WorkbookRejected(Rejection.NOT_XLSX)
    if _MACRO_PART in names:
        raise WorkbookRejected(Rejection.MACROS)
    unpacked = sum(entry.file_size for entry in entries)
    encrypted = any(entry.flag_bits & _ENCRYPTED_FLAG for entry in entries)
    if len(entries) > MAX_ZIP_ENTRIES or unpacked > limits.max_unpacked_bytes or encrypted:
        raise WorkbookRejected(Rejection.UNREADABLE)


def read_sheet(data: bytes, columns: Sequence[ImportColumn], limits: Limits) -> Sheet:
    """The first visible sheet: headings in its first non-empty row, data rows below."""
    try:
        workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=True, keep_links=False)
    except Exception as exc:
        # openpyxl raises many types for damaged files; all mean the same to the user.
        raise WorkbookRejected(Rejection.UNREADABLE) from exc
    try:
        sheet = next(
            (
                ws
                for ws in workbook.worksheets
                if getattr(ws, "sheet_state", "visible") == "visible"
            ),
            None,
        )
        if sheet is None:
            raise WorkbookRejected(Rejection.NO_SHEET)
        # Some programs write wrong sheet dimensions; without this, cells can be missed.
        sheet.reset_dimensions()
        rows = enumerate(sheet.iter_rows(values_only=True), start=1)
        return _read_rows(sheet.title, rows, columns, limits.max_rows)
    except WorkbookRejected:
        raise
    except Exception as exc:
        raise WorkbookRejected(Rejection.UNREADABLE) from exc
    finally:
        workbook.close()


def _read_rows(
    title: str,
    rows: Iterable[tuple[int, tuple[object, ...]]],
    columns: Sequence[ImportColumn],
    max_rows: int,
) -> Sheet:
    iterator = iter(rows)
    header = next(((n, cells) for n, cells in iterator if any(_cell(c) for c in cells)), None)
    if header is None:
        raise WorkbookRejected(Rejection.NO_HEADER)
    positions, ignored = _map_headers(header[1], columns)

    found: list[SheetRow] = []
    for number, cells in iterator:
        values: dict[str, ImportValue] = {}
        for index, key in positions.items():
            value = _cell(cells[index]) if index < len(cells) else None
            if value is not None:
                values[key] = value
        if not values:
            continue
        if len(found) == max_rows:
            raise WorkbookRejected(Rejection.TOO_MANY_ROWS, limit=f"{max_rows:,}")
        found.append(SheetRow(number, values))
    if not found:
        raise WorkbookRejected(Rejection.NO_ROWS)
    return Sheet(title, found, ignored)


def _normalise(text: str) -> str:
    return " ".join(text.split()).casefold()


def _map_headers(
    cells: tuple[object, ...], columns: Sequence[ImportColumn]
) -> tuple[dict[int, str], list[str]]:
    by_header = {_normalise(column.header): column for column in columns}
    positions: dict[int, str] = {}
    seen: dict[str, ImportColumn] = {}
    duplicates: list[str] = []
    ignored: list[str] = []
    for index, raw in enumerate(cells):
        text = _cell(raw)
        if text is None:
            continue
        column = by_header.get(_normalise(str(text)))
        if column is None:
            ignored.append(str(text))
        elif column.key in seen:
            duplicates.append(column.header)
        else:
            seen[column.key] = column
            positions[index] = column.key
    if duplicates:
        raise WorkbookRejected(Rejection.DUPLICATE_COLUMNS, columns=", ".join(duplicates))
    missing = [c.header for c in columns if c.required and c.key not in seen]
    if missing:
        raise WorkbookRejected(Rejection.MISSING_COLUMNS, columns=", ".join(missing))
    return positions, ignored


def _cell(value: object) -> ImportValue | None:
    """Trimmed text, numbers, booleans and dates; empty text and blank cells become None."""
    if value is None:
        return None
    if isinstance(value, str):
        return value.strip() or None
    if isinstance(value, bool | int | float | datetime | date | time):
        return value
    # Durations and anything unusual are shown as text.
    return str(value)
