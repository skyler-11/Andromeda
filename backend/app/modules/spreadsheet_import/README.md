# Spreadsheet import module (`spreadsheet_import`)

Lets people add many records at once from an Excel workbook (.xlsx). Every row is checked and
shown before anything is saved; the import then saves all accepted rows in one transaction.
The module provides the upload checks, workbook reading, preview, commit and page. Each app
feature describes only its own columns and rules.

## Enable

1. `APP_MODULES=spreadsheet_import` (combine with others, e.g. `APP_MODULES=audit,spreadsheet_import`).
2. Optional settings (prefix `SPREADSHEET_IMPORT_`):

   | Setting | Default | Notes |
   | --- | --- | --- |
   | `SPREADSHEET_IMPORT_MAX_FILE_BYTES` | 5242880 (5 MB) | 10 KB to 50 MB. Requests under `/api/v1/imports/` may be this size plus 1 MB for the form, instead of `APP_MAX_BODY_BYTES`; other routes keep the normal limit |
   | `SPREADSHEET_IMPORT_MAX_ROWS` | 5000 | 1 to 50,000 data rows |
   | `SPREADSHEET_IMPORT_MAX_UNPACKED_BYTES` | 104857600 (100 MB) | How far a workbook may expand when unzipped (against "zip bombs") |

   Behind IIS, request filtering refuses bodies over about 28.6 MB by default (the kit's
   `web.config` does not change it). Raise `maxAllowedContentLength` there before allowing files
   that large.
3. Restart. Features that registered an import show their entry point (Requests shows
   "Import from Excel"); the page is `/imports/{key}`.

## How it works

- **Workbook checks.** The file must be a real .xlsx zip within the size, entry-count and
  unpacked-size limits. Old .xls, password-protected and macro-enabled workbooks are refused with
  a clear message. XML is parsed with `defusedxml`.
- **Reading.** Only the first visible sheet is read, with cached values (`data_only`), so a
  formula is never evaluated and one without a saved result reads as empty. Headings are
  matched ignoring case and surrounding spaces. Unknown columns are listed and ignored. A
  missing required column, a duplicate heading, no rows or too many rows refuse the file.
- **Preview** (`POST /imports/{key}/preview`) runs the feature's `parse` on every row and
  returns each row with its problems, plus a SHA-256 checksum. Nothing is saved.
- **Commit** (`POST /imports/{key}/commit`) receives the same file again together with that
  checksum. Nothing is stored between the two steps, so this works with several server processes.
  The file is checked again. Commit is refused if the checksum differs, or if any row has
  problems and `skipInvalid` is false. Otherwise the feature's `save` adds the accepted rows, and
  one audit event (`spreadsheet_import.saved`, with file name, checksum and counts) is committed
  in the same transaction.
- **Retries.** Apply `uv run alembic upgrade head` before deployment. The UI sends the preview's
  `operationId` on every save attempt. A successful transaction also stores one `import_receipts`
  row with user ID, import key, operation ID, checksum, skip choice and counts, not workbook data.
  Retrying the same review returns those counts. Starting over, including after a page reload,
  creates a new operation and can import the same records again. Receipts do not expire; dropping
  them on downgrade loses retry protection, not the imported records. Feature saves must not
  commit independently or perform external side effects.
- **Load.** At most two workbooks are parsed at once per process. Others wait up to 30 seconds,
  then get 503 `IMPORT_BUSY`.
- **Access.** Any signed-in user may open `/imports`. Each import has a minimum role; the server
  checks it on every call, and the list shows only allowed imports. Uploads need the CSRF header.
- **Logs.** Refused files are logged with the reason and, for unreadable files, only the parser's
  exception type, never file content.

The API is described in `CONTRACT.md`. The frontend half is `frontend/src/modules/spreadsheet-import/`.
Features link to it only when `useModuleEnabled('spreadsheet_import')` is true.

The page shows Upload, Review and Complete. Review opens on Problems when any rows fail.
All, Ready and Problems page through the checked workbook locally, 25 rows at a time, keeping
the original worksheet row numbers. Filters and pages never restrict the save. Replace the
file to check corrections, or explicitly skip problem rows to import all ready rows. Completion
shows the saved and skipped counts returned by the server.

## Adding an import to a feature

```python
# app/features/assets/importer.py
from collections.abc import Mapping, Sequence
from app.platform.imports import ImportColumn, ImportContext, ImportValue, SpreadsheetImport
from app.platform.auth.models import Role


def parse_row(context: ImportContext, values: Mapping[str, ImportValue]) -> NewAsset:
    # Raise ImportRowError({"tag": "Already registered"}) or let pydantic's ValidationError out.
    return NewAsset.model_validate(values)


def save_rows(context: ImportContext, rows: Sequence[NewAsset]) -> None:
    # Add to context.session only; the module commits once, with the audit event.
    context.session.add_all(Asset(**row.model_dump()) for row in rows)


ASSET_IMPORT = SpreadsheetImport[NewAsset](
    key="assets",
    title="Assets",
    columns=(
        ImportColumn("tag", "Asset tag", required=True, hint="Up to 20 characters"),
        ImportColumn("name", "Name", required=True),
    ),
    parse=parse_row,
    save=save_rows,
    min_role=Role.ADMIN,
    return_path="/assets",
)

# app/features/assets/__init__.py, inside register():
registrar.add_spreadsheet_import(ASSET_IMPORT)
```

Registering is safe when the module is off: nothing is exposed. Keys must be unique; a duplicate
stops the app at startup. Values arrive as Excel stores them (text, numbers, booleans, dates and
times), so convert where a text field may hold a number, as `features/requests/importer.py` does.
In the frontend, link to `importPath(key)` from `@/modules/spreadsheet-import/imports.paths`.

## Limits

- One sheet per import; no column mapping screen (headings must match).
- Rows are inserted, never updated. Duplicate detection is up to the feature's `parse`.
- All rows are saved in one transaction, so a very large import holds one database transaction
  for its duration.
