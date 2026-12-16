"""Workbook checks of the spreadsheet import module, on synthetic files."""

import io
import zipfile
from datetime import date, datetime
from typing import Any

import pytest
from openpyxl import Workbook

from app.modules.spreadsheet_import.constants import Rejection
from app.modules.spreadsheet_import.workbook import Limits, WorkbookRejected, check_file, read_sheet
from app.platform.imports import ImportColumn

LIMITS = Limits(max_file_bytes=1024 * 1024, max_unpacked_bytes=10 * 1024 * 1024, max_rows=3)
COLUMNS = (ImportColumn("title", "Title", required=True), ImportColumn("when", "Due date"))


def xlsx(*rows: tuple[Any, ...]) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    assert sheet is not None
    for row in rows:
        sheet.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def _with_part(data: bytes, name: str, content: bytes) -> bytes:
    buffer = io.BytesIO(data)
    with zipfile.ZipFile(buffer, "a", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(name, content)
    return buffer.getvalue()


def _reason(data: bytes, limits: Limits = LIMITS) -> Rejection:
    with pytest.raises(WorkbookRejected) as caught:
        check_file(data, limits)
        read_sheet(data, COLUMNS, limits)
    return caught.value.reason


def test_files_are_judged_by_content_not_name() -> None:
    plain_zip = io.BytesIO()
    with zipfile.ZipFile(plain_zip, "w") as archive:
        archive.writestr("readme.txt", "hello")

    assert _reason(b"") is Rejection.EMPTY
    assert _reason(b"x" * (LIMITS.max_file_bytes + 1)) is Rejection.TOO_LARGE
    assert _reason(b"Title,Due date\nA,B\n") is Rejection.NOT_XLSX
    assert _reason(plain_zip.getvalue()) is Rejection.NOT_XLSX
    # Old .xls files and password-protected workbooks are both OLE compound files.
    assert _reason(bytes.fromhex("d0cf11e0a1b11ae1") + b"\0" * 512) is Rejection.LEGACY_OR_PROTECTED
    assert _reason(b"PK\x03\x04" + b"\0" * 100) is Rejection.UNREADABLE


def test_macros_and_zip_bombs_are_refused_before_parsing() -> None:
    good = xlsx(("Title",), ("A",))

    assert _reason(_with_part(good, "xl/vbaProject.bin", b"\0")) is Rejection.MACROS
    bomb = _with_part(good, "xl/padding.bin", b"\0" * (LIMITS.max_unpacked_bytes + 1))
    assert len(bomb) < LIMITS.max_file_bytes
    assert _reason(bomb) is Rejection.UNREADABLE


def test_headings_are_matched_loosely_and_problems_named() -> None:
    data = xlsx((None,), ("  TITLE ", "due   date", "Notes"), ("Laptop", date(2030, 1, 2), "x"))

    sheet = read_sheet(data, COLUMNS, LIMITS)

    assert sheet.ignored_headers == ["Notes"]
    # Excel stores dates as date-times.
    assert [(row.number, row.values) for row in sheet.rows] == [
        (3, {"title": "Laptop", "when": datetime(2030, 1, 2)}),
    ]
    with pytest.raises(WorkbookRejected) as missing:
        read_sheet(xlsx(("Due date",), ("x",)), COLUMNS, LIMITS)
    assert (missing.value.reason, missing.value.details) == (
        Rejection.MISSING_COLUMNS,
        {"columns": "Title"},
    )
    assert _reason(xlsx(("Title", "title"), ("a", "b"))) is Rejection.DUPLICATE_COLUMNS
    assert _reason(xlsx()) is Rejection.NO_HEADER
    assert _reason(xlsx(("Title",))) is Rejection.NO_ROWS


def test_blank_rows_are_skipped_and_the_row_limit_applies() -> None:
    sheet = read_sheet(xlsx(("Title",), ("a",), (None,), ("  ",), ("b",)), COLUMNS, LIMITS)

    assert [(row.number, row.values) for row in sheet.rows] == [
        (2, {"title": "a"}),
        (5, {"title": "b"}),
    ]
    assert _reason(xlsx(("Title",), ("a",), ("b",), ("c",), ("d",))) is Rejection.TOO_MANY_ROWS


def test_hidden_sheets_are_ignored_and_formulas_are_not_evaluated() -> None:
    workbook = Workbook()
    hidden = workbook.active
    assert hidden is not None
    hidden.sheet_state = "hidden"
    hidden.append(("Title",))
    hidden.append(("from the hidden sheet",))
    visible = workbook.create_sheet("Visible")
    for row in (("Title",), ("=1+1",), ("shown",)):
        visible.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)

    sheet = read_sheet(buffer.getvalue(), COLUMNS, LIMITS)

    # A formula without a value cached by Excel reads as empty, never as its text.
    assert (sheet.name, [(row.number, row.values) for row in sheet.rows]) == (
        "Visible",
        [(3, {"title": "shown"})],
    )
