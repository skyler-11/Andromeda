"""Spreadsheet-safe values for CSV and Excel downloads.

Exported text often comes from users (names, log messages). Spreadsheet programs run a cell that
starts with `=`, `+`, `-`, `@` or `|` as a formula, even after leading spaces or control
characters, so such text gets a leading apostrophe.
"""

import csv
import io
from collections.abc import Iterable, Iterator, Sequence
from datetime import datetime
from typing import Any
from urllib.parse import quote

from openpyxl import Workbook

_FORMULA_STARTS = ("=", "+", "-", "@", "|")
_CONTROL_STARTS = ("\t", "\r")
CellValue = str | int | float | bool | datetime | None


def _is_blank_or_control(char: str) -> bool:
    code = ord(char)
    return char.isspace() or code < 0x20 or 0x7F <= code <= 0x9F


def safe_cell(value: CellValue) -> str | int | float | bool | None:
    if value is None or isinstance(value, bool | int | float):
        return value
    text = value.isoformat() if isinstance(value, datetime) else value
    if text.startswith(_CONTROL_STARTS):
        return f"'{text}"
    first = next((text[i:] for i, char in enumerate(text) if not _is_blank_or_control(char)), "")
    return f"'{text}" if first.startswith(_FORMULA_STARTS) else text


def csv_chunks(header: Sequence[str], rows: Iterable[Sequence[CellValue]]) -> Iterator[str]:
    """CSV text row by row, so large exports stream instead of building in memory."""
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    # The byte order mark makes Excel read the file as UTF-8.
    yield "\ufeff"
    writer.writerow(header)
    for row in rows:
        writer.writerow([safe_cell(value) for value in row])
        if buffer.tell() > 64 * 1024:
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate()
    yield buffer.getvalue()


def xlsx_bytes(title: str, header: Sequence[str], rows: Iterable[Sequence[CellValue]]) -> bytes:
    """One-sheet workbook, built write-only. Times become UTC text: cells hold no timezone."""
    workbook = Workbook(write_only=True)
    sheet = workbook.create_sheet(title)
    sheet.append(list(header))
    for row in rows:
        sheet.append([safe_cell(value) for value in row])
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def attachment(filename: str) -> dict[str, str]:
    return {"Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}"}


def download_responses(*media_types: str) -> dict[int | str, dict[str, Any]]:
    """OpenAPI entry for a 200 that returns a file rather than JSON."""
    return {200: {"content": {media: {} for media in media_types}}}
