"""Audit trail downloads: CSV streams, Excel is built in a write-only workbook."""

import io
from collections.abc import Iterator, Sequence

from openpyxl import Workbook

from app.modules.audit.constants import EXPORT_COLUMNS
from app.modules.audit.models import AuditEntry
from app.platform.tabular import CellValue, csv_chunks, safe_cell

SHEET_TITLE = "Audit events"


def _row(entry: AuditEntry) -> tuple[CellValue, ...]:
    return (
        entry.occurred_at,
        entry.action,
        entry.outcome,
        entry.actor_id,
        entry.actor_username,
        entry.target_type,
        entry.target_id,
        entry.request_id,
        entry.client_ip,
        entry.details,
    )


def csv_export(entries: Sequence[AuditEntry]) -> Iterator[str]:
    return csv_chunks(EXPORT_COLUMNS, (_row(entry) for entry in entries))


def xlsx_export(entries: Sequence[AuditEntry]) -> bytes:
    workbook = Workbook(write_only=True)
    sheet = workbook.create_sheet(SHEET_TITLE)
    sheet.append(list(EXPORT_COLUMNS))
    for entry in entries:
        # Times as UTC text: Excel cells cannot hold a timezone.
        sheet.append([safe_cell(value) for value in _row(entry)])
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
