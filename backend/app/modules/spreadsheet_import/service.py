"""Checks uploaded workbooks row by row and saves the accepted rows through the feature."""

import hashlib
import secrets
import threading
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time
from typing import Any

from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.spreadsheet_import.constants import (
    AUDIT_TARGET,
    FILE_NAME_MAX,
    PARSE_WAIT_SECONDS,
    REJECTION_MESSAGES,
    ImportAuditActions,
    ImportErrorCodes,
    ImportErrorMessages,
    ImportLogEvents,
    ImportText,
    Rejection,
)
from app.modules.spreadsheet_import.models import ImportReceipt
from app.modules.spreadsheet_import.schemas import (
    ImportPreview,
    ImportResult,
    PreviewRow,
    PreviewValue,
    RowProblem,
)
from app.modules.spreadsheet_import.workbook import (
    Limits,
    Sheet,
    WorkbookRejected,
    check_file,
    read_sheet,
)
from app.platform.audit import AuditEvent, AuditRecorder
from app.platform.auth.service import Principal
from app.platform.errors import AppError
from app.platform.imports import ImportContext, ImportRowError, ImportValue, SpreadsheetImport
from app.platform.logging import get_logger


@dataclass(frozen=True)
class ImportRuntime:
    limits: Limits
    # Bounds how many workbooks are parsed at once across the process.
    slots: threading.BoundedSemaphore


@dataclass(frozen=True)
class CheckedRow:
    number: int
    values: dict[str, ImportValue]
    problems: list[RowProblem]
    parsed: Any


@dataclass(frozen=True)
class Upload:
    name: str
    data: bytes

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.data).hexdigest()


def _size(limit: int) -> str:
    return f"{limit / (1024 * 1024):.0f} MB" if limit >= 1024 * 1024 else f"{limit // 1024} KB"


def _rejected(exc: WorkbookRejected, limits: Limits) -> AppError:
    details = dict(exc.details)
    if exc.reason is Rejection.TOO_LARGE:
        details["limit"] = _size(limits.max_file_bytes)
    status = 413 if exc.reason is Rejection.TOO_LARGE else 422
    message = REJECTION_MESSAGES[exc.reason].format(**details)
    code = ImportErrorCodes.FILE_REJECTED.format(reason=exc.reason.value.upper())
    return AppError(status, message, code)


def _wire(value: ImportValue) -> PreviewValue:
    return value.isoformat() if isinstance(value, datetime | date | time) else value


def _problems(exc: ValidationError | ImportRowError, keys: set[str]) -> list[RowProblem]:
    if isinstance(exc, ImportRowError):
        return [
            RowProblem(column=key if key in keys else None, message=message)
            for key, message in exc.problems.items()
        ]
    messages: dict[str | None, list[str]] = {}
    for error in exc.errors(include_input=False, include_url=False):
        location = error["loc"][0] if error["loc"] else None
        column = location if isinstance(location, str) and location in keys else None
        text = ImportText.REQUIRED if error["type"] == "missing" else error["msg"]
        messages.setdefault(column, []).append(text)
    return [
        RowProblem(column=column, message=ImportText.PROBLEM_SEPARATOR.join(texts))
        for column, texts in messages.items()
    ]


class ImportService:
    def __init__(
        self,
        session: Session,
        runtime: ImportRuntime,
        audit: AuditRecorder,
        clock: Callable[[], datetime],
    ) -> None:
        self.session = session
        self.runtime = runtime
        self.audit = audit
        self.clock = clock
        self.log = get_logger()

    def preview(
        self, definition: SpreadsheetImport[Any], actor: Principal, upload: Upload
    ) -> ImportPreview:
        sheet, rows = self._check(definition, actor, upload)
        invalid = sum(1 for row in rows if row.problems)
        return ImportPreview(
            operation_id=secrets.token_hex(16),
            file_name=upload.name,
            sha256=upload.sha256,
            sheet=sheet.name,
            total_rows=len(rows),
            valid_rows=len(rows) - invalid,
            invalid_rows=invalid,
            ignored_headers=sheet.ignored_headers,
            rows=[
                PreviewRow(
                    row=row.number,
                    values={key: _wire(value) for key, value in row.values.items()},
                    problems=row.problems,
                )
                for row in rows
            ],
        )

    def save(
        self,
        definition: SpreadsheetImport[Any],
        actor: Principal,
        upload: Upload,
        expected_sha256: str,
        skip_invalid: bool,
        operation_id: str | None = None,
    ) -> ImportResult:
        if upload.sha256 != expected_sha256:
            raise AppError(409, ImportErrorMessages.FILE_CHANGED, ImportErrorCodes.FILE_CHANGED)
        if operation_id is not None:
            receipt = self.session.get(ImportReceipt, (actor.user_id, definition.key, operation_id))
            if receipt is not None:
                return self._replay(receipt, expected_sha256, skip_invalid)
        _, rows = self._check(definition, actor, upload)
        accepted = [row.parsed for row in rows if not row.problems]
        skipped = len(rows) - len(accepted)
        if skipped and not skip_invalid:
            raise AppError(422, ImportErrorMessages.HAS_PROBLEMS, ImportErrorCodes.HAS_PROBLEMS)
        if not accepted:
            raise AppError(
                422, ImportErrorMessages.NOTHING_TO_SAVE, ImportErrorCodes.NOTHING_TO_SAVE
            )
        if operation_id is not None:
            receipt = ImportReceipt(
                actor_id=actor.user_id,
                import_key=definition.key,
                operation_id=operation_id,
                sha256=expected_sha256,
                skip_invalid=skip_invalid,
                saved=len(accepted),
                skipped=skipped,
            )
            self.session.add(receipt)
            try:
                # Claim before feature writes. A competing insert waits for commit or rollback.
                self.session.flush()
            except IntegrityError:
                self.session.rollback()
                winner = self.session.get(
                    ImportReceipt, (actor.user_id, definition.key, operation_id)
                )
                if winner is None:
                    raise
                return self._replay(winner, expected_sha256, skip_invalid)
        definition.save(self._context(actor), accepted)
        self.audit.record(
            self.session,
            AuditEvent(
                action=ImportAuditActions.SAVED,
                actor_id=actor.user_id,
                actor_username=actor.username,
                target_type=AUDIT_TARGET,
                target_id=definition.key,
                details={
                    "file": upload.name,
                    "sha256": upload.sha256,
                    "saved": len(accepted),
                    "skipped": skipped,
                },
            ),
        )
        self.session.commit()
        self.log.info(
            ImportLogEvents.SAVED,
            key=definition.key,
            user_id=actor.user_id,
            saved=len(accepted),
            skipped=skipped,
        )
        return ImportResult(saved=len(accepted), skipped=skipped)

    @staticmethod
    def _replay(receipt: ImportReceipt, sha256: str, skip_invalid: bool) -> ImportResult:
        if receipt.sha256 != sha256 or receipt.skip_invalid != skip_invalid:
            raise AppError(
                409, ImportErrorMessages.OPERATION_CONFLICT, ImportErrorCodes.OPERATION_CONFLICT
            )
        return ImportResult(saved=receipt.saved, skipped=receipt.skipped)

    def _context(self, actor: Principal) -> ImportContext:
        return ImportContext(session=self.session, actor=actor, now=self.clock())

    def _check(
        self, definition: SpreadsheetImport[Any], actor: Principal, upload: Upload
    ) -> tuple[Sheet, list[CheckedRow]]:
        limits = self.runtime.limits
        if not self.runtime.slots.acquire(timeout=PARSE_WAIT_SECONDS):
            raise AppError(503, ImportErrorMessages.BUSY, ImportErrorCodes.BUSY)
        try:
            check_file(upload.data, limits)
            sheet = read_sheet(upload.data, definition.columns, limits)
        except WorkbookRejected as exc:
            event = ImportLogEvents.REJECTED
            if exc.reason is Rejection.UNREADABLE:
                event = ImportLogEvents.UNREADABLE
            # The cause's type only: messages from a parser can quote file content.
            cause = type(exc.__cause__).__name__ if exc.__cause__ else None
            self.log.info(event, key=definition.key, reason=exc.reason.value, cause=cause)
            raise _rejected(exc, limits) from None
        finally:
            self.runtime.slots.release()

        context = self._context(actor)
        keys = {column.key for column in definition.columns}
        checked: list[CheckedRow] = []
        for row in sheet.rows:
            try:
                parsed = definition.parse(context, row.values)
                problems: list[RowProblem] = []
            except (ImportRowError, ValidationError) as exc:
                parsed, problems = None, _problems(exc, keys)
            checked.append(CheckedRow(row.number, row.values, problems, parsed))
        return sheet, checked


def upload_name(name: str | None) -> str:
    """The file's name for display and the audit trail only, never for storage."""
    cleaned = "".join(char for char in (name or "") if char.isprintable()).strip()
    return cleaned[-FILE_NAME_MAX:] or "workbook.xlsx"
