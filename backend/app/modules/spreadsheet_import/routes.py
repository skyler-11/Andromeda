"""Upload an Excel workbook, see every row checked, then import the accepted rows.

Nothing is stored between the two steps: the browser sends the same file again to import it,
with the checksum from the preview so a changed file is refused.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, Path, Request, Response, UploadFile
from sqlalchemy.orm import Session

from app.modules.spreadsheet_import.constants import (
    KEY_PATTERN,
    OPERATION_ID_PATTERN,
    SHA256_PATTERN,
    XLSX_MEDIA_TYPE,
    ImportErrorCodes,
    ImportErrorMessages,
    ImportMessages,
)
from app.modules.spreadsheet_import.schemas import (
    ImportDefinitionOut,
    ImportPreview,
    ImportResult,
    ImportSummary,
)
from app.modules.spreadsheet_import.service import ImportRuntime, ImportService, Upload, upload_name
from app.platform.audit import AuditRecorder, get_audit_recorder
from app.platform.auth.constants import AuthErrorCodes, AuthErrorMessages
from app.platform.auth.dependencies import CurrentUser
from app.platform.auth.models import ROLE_RANK
from app.platform.auth.service import Principal
from app.platform.database import get_session
from app.platform.errors import AppError
from app.platform.imports import SpreadsheetImport
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success
from app.platform.tabular import attachment, download_responses, xlsx_bytes

router = APIRouter(prefix="/imports", tags=["spreadsheet import"])


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


def _runtime(request: Request) -> ImportRuntime:
    runtime: ImportRuntime = request.app.state.spreadsheet_import
    return runtime


def _definitions(request: Request) -> dict[str, SpreadsheetImport[Any]]:
    definitions: dict[str, SpreadsheetImport[Any]] = request.app.state.spreadsheet_imports
    return definitions


def _allowed(user: Principal, definition: SpreadsheetImport[Any]) -> bool:
    return ROLE_RANK[user.role] >= ROLE_RANK[definition.min_role]


def _definition(
    request: Request,
    key: Annotated[str, Path(pattern=KEY_PATTERN)],
    user: CurrentUser,
) -> SpreadsheetImport[Any]:
    definition = _definitions(request).get(key)
    if definition is None:
        raise AppError(404, ImportErrorMessages.NOT_FOUND, ImportErrorCodes.NOT_FOUND)
    if not _allowed(user, definition):
        raise AppError(403, AuthErrorMessages.FORBIDDEN, AuthErrorCodes.FORBIDDEN)
    return definition


def _service(
    request: Request,
    session: Annotated[Session, Depends(get_session)],
    audit: Annotated[AuditRecorder, Depends(get_audit_recorder)],
) -> ImportService:
    return ImportService(session, _runtime(request), audit, request.app.state.auth.clock)


Definition = Annotated[SpreadsheetImport[Any], Depends(_definition)]
Service = Annotated[ImportService, Depends(_service)]
Workbook = Annotated[UploadFile, File(description="The .xlsx workbook")]


def _read(request: Request, file: UploadFile) -> Upload:
    # One byte over the limit is enough to know the file is too large.
    data = file.file.read(_runtime(request).limits.max_file_bytes + 1)
    return Upload(name=upload_name(file.filename), data=data)


@router.get("", responses=_errors(401, 403))
def list_imports(request: Request, user: CurrentUser) -> SuccessEnvelope[list[ImportSummary]]:
    """Imports the caller may use."""
    items = [
        ImportSummary(key=definition.key, title=definition.title)
        for definition in _definitions(request).values()
        if _allowed(user, definition)
    ]
    return success(items, ImportMessages.LISTED)


@router.get("/{key}", responses=_errors(401, 403, 404))
def get_import(request: Request, definition: Definition) -> SuccessEnvelope[ImportDefinitionOut]:
    limits = _runtime(request).limits
    out = ImportDefinitionOut.of(definition, limits.max_file_bytes, limits.max_rows)
    return success(out, ImportMessages.FOUND)


@router.get(
    "/{key}/template",
    response_class=Response,
    responses=download_responses(XLSX_MEDIA_TYPE) | _errors(401, 403, 404),
)
def download_template(request: Request, definition: Definition) -> Response:
    """An empty workbook with the expected column headings."""
    headers = [column.header for column in definition.columns]
    filename = f"{request.app.state.settings.short_name}-{definition.key}-template.xlsx"
    content = xlsx_bytes(definition.title[:31], headers, [])
    return Response(content, media_type=XLSX_MEDIA_TYPE, headers=attachment(filename))


@router.post("/{key}/preview", responses=_errors(401, 403, 404, 413, 422, 503))
def preview_import(
    request: Request,
    definition: Definition,
    user: CurrentUser,
    service: Service,
    file: Workbook,
) -> SuccessEnvelope[ImportPreview]:
    """Check every row without saving anything."""
    result = service.preview(definition, user, _read(request, file))
    return success(result, ImportMessages.PREVIEWED)


@router.post("/{key}/commit", responses=_errors(401, 403, 404, 409, 413, 422, 503))
def commit_import(
    request: Request,
    definition: Definition,
    user: CurrentUser,
    service: Service,
    file: Workbook,
    sha256: Annotated[str, Form(pattern=SHA256_PATTERN)],
    skip_invalid: Annotated[bool, Form(alias="skipInvalid")] = False,
    operation_id: Annotated[
        str | None, Form(alias="operationId", pattern=OPERATION_ID_PATTERN)
    ] = None,
) -> SuccessEnvelope[ImportResult]:
    """Check the same file again and save every accepted row in one transaction.

    Refused with 422 `IMPORT_HAS_PROBLEMS` if any row has problems, unless `skipInvalid` is set.
    """
    result = service.save(
        definition, user, _read(request, file), sha256, skip_invalid, operation_id
    )
    return success(result, ImportMessages.SAVED.format(saved=result.saved))
