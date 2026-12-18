"""Response shapes for the spreadsheet import endpoints."""

from app.platform.imports import ImportColumn, SpreadsheetImport
from app.platform.responses import ApiModel

# Cell values as sent to the browser: dates and times become ISO 8601 text.
PreviewValue = str | int | float | bool


class ImportColumnOut(ApiModel):
    key: str
    header: str
    required: bool
    hint: str

    @classmethod
    def of(cls, column: ImportColumn) -> "ImportColumnOut":
        return cls(key=column.key, header=column.header, required=column.required, hint=column.hint)


class ImportSummary(ApiModel):
    key: str
    title: str


class ImportDefinitionOut(ImportSummary):
    columns: list[ImportColumnOut]
    max_file_bytes: int
    max_rows: int
    return_path: str | None

    @classmethod
    def of(
        cls, definition: SpreadsheetImport[object], max_file_bytes: int, max_rows: int
    ) -> "ImportDefinitionOut":
        return cls(
            key=definition.key,
            title=definition.title,
            columns=[ImportColumnOut.of(column) for column in definition.columns],
            max_file_bytes=max_file_bytes,
            max_rows=max_rows,
            return_path=definition.return_path,
        )


class RowProblem(ApiModel):
    # Column key, or None for a problem with the row as a whole.
    column: str | None
    message: str


class PreviewRow(ApiModel):
    row: int
    values: dict[str, PreviewValue]
    problems: list[RowProblem]


class ImportPreview(ApiModel):
    operation_id: str
    file_name: str
    # Send back on commit, so exactly the checked file is imported.
    sha256: str
    sheet: str
    total_rows: int
    valid_rows: int
    invalid_rows: int
    ignored_headers: list[str]
    rows: list[PreviewRow]


class ImportResult(ApiModel):
    saved: int
    skipped: int
