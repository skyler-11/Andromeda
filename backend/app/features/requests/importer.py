"""Excel import of requests: each row becomes a pending request from the person importing it.

Used only when the `spreadsheet_import` module is enabled. The module records one audit event
for the whole import.
"""

from collections.abc import Mapping, Sequence
from datetime import date, datetime, time

from app.features.requests.constants import IMPORT_KEY, RequestImportText
from app.features.requests.repository import RequestRepository
from app.features.requests.schemas import NewRequest
from app.features.requests.service import new_request
from app.platform.imports import ImportColumn, ImportContext, ImportValue, SpreadsheetImport

_TEXT_FIELDS = ("title", "details", "category")


def _as_text(value: ImportValue) -> str:
    # Excel stores "2024" or a date typed into a text column as a number or date.
    if isinstance(value, datetime | date | time):
        return value.isoformat()
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def parse_row(_: ImportContext, values: Mapping[str, ImportValue]) -> NewRequest:
    data = {key: _as_text(value) for key, value in values.items() if key in _TEXT_FIELDS}
    if "category" in data:
        data["category"] = data["category"].strip().lower()
    return NewRequest.model_validate(data)


def save_rows(context: ImportContext, rows: Sequence[NewRequest]) -> None:
    requests = [new_request(row, context.actor.user_id, context.now) for row in rows]
    RequestRepository(context.session).add_all(requests)


REQUEST_IMPORT = SpreadsheetImport[NewRequest](
    key=IMPORT_KEY,
    title=RequestImportText.TITLE,
    columns=(
        ImportColumn(
            "title",
            RequestImportText.TITLE_HEADER,
            required=True,
            hint=RequestImportText.TITLE_HINT,
        ),
        ImportColumn(
            "details", RequestImportText.DETAILS_HEADER, hint=RequestImportText.DETAILS_HINT
        ),
        ImportColumn(
            "category", RequestImportText.CATEGORY_HEADER, hint=RequestImportText.CATEGORY_HINT
        ),
    ),
    parse=parse_row,
    save=save_rows,
    return_path="/requests",
)
