"""Spreadsheet imports: how a feature accepts many records at once from an Excel workbook.

A feature describes its columns, how to check one row and how to save the checked rows, then
registers the description with `Registrar.add_spreadsheet_import`. The optional
`spreadsheet_import` module does the rest: upload checks, reading the workbook, the preview and
the commit. Without that module the descriptions are kept but nothing is exposed.
"""

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, time

from sqlalchemy.orm import Session

from app.platform.auth.models import Role
from app.platform.auth.service import Principal

# A cell as read from the workbook. Empty cells are left out of the row instead.
ImportValue = str | int | float | bool | datetime | date | time


@dataclass(frozen=True)
class ImportColumn:
    # Key in the row mapping `parse` receives.
    key: str
    # Column heading in the workbook, matched ignoring case and surrounding spaces.
    header: str
    # The workbook must have this heading. Whether a value is needed is up to `parse`.
    required: bool = False
    # One line shown on the import page, e.g. the accepted values.
    hint: str = ""


class ImportRowError(ValueError):
    """Raise from `parse` to reject a row. Messages are keyed by column key; "" means the row."""

    def __init__(self, problems: Mapping[str, str]) -> None:
        super().__init__("; ".join(problems.values()))
        self.problems = dict(problems)


@dataclass(frozen=True)
class ImportContext:
    """Given to `parse` and `save`. `save` only adds to `session`; the module commits once."""

    session: Session
    actor: Principal
    now: datetime


@dataclass(frozen=True)
class SpreadsheetImport[RowT]:
    # Lowercase letters, digits and hyphens; part of the URL, e.g. `/imports/requests`.
    key: str
    title: str
    columns: tuple[ImportColumn, ...]
    # Turn one row into a checked value. Raise `ImportRowError` or a pydantic `ValidationError`.
    parse: Callable[[ImportContext, Mapping[str, ImportValue]], RowT]
    # Store all checked rows in the context's session, in the given order.
    save: Callable[[ImportContext, Sequence[RowT]], None]
    # Lowest role allowed to use this import. The server checks it; the UI only hides entries.
    min_role: Role = Role.USER
    # Where the import page links back to, e.g. "/requests".
    return_path: str | None = None
