"""Spreadsheet import module: off by default; checks a workbook, then imports the accepted rows."""

import io
import json
from collections.abc import Callable, Mapping, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from typing import Any

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from openpyxl import Workbook, load_workbook
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.modules.audit import AUDIT
from app.modules.audit.models import AuditEntry
from app.modules.spreadsheet_import import SPREADSHEET_IMPORT
from app.platform.auth.models import Role
from app.platform.imports import (
    ImportColumn,
    ImportContext,
    ImportRowError,
    ImportValue,
    SpreadsheetImport,
)
from app.platform.modules import ModuleConfigError, ModuleSpec, Registrar
from tests.helpers import add_user, csrf, error_code, https_client, login

IMPORTS = "/api/v1/imports"
saved: list[list["Person"]] = []


class Person(BaseModel):
    name: str = Field(min_length=1, max_length=20)
    age: int = Field(ge=0)


def _parse(_: ImportContext, values: Mapping[str, ImportValue]) -> Person:
    if values.get("name") == "Nobody":
        raise ImportRowError({"": "Nobody cannot be imported"})
    return Person.model_validate(values)


def _save(context: ImportContext, rows: Sequence[Person]) -> None:
    assert context.actor.username
    saved.append(list(rows))


def _people(key: str = "people", min_role: Role = Role.USER) -> SpreadsheetImport[Person]:
    return SpreadsheetImport[Person](
        key=key,
        title="People",
        columns=(ImportColumn("name", "Name", required=True), ImportColumn("age", "Age")),
        parse=_parse,
        save=_save,
        min_role=min_role,
        return_path="/people",
    )


def _register_people(registrar: Registrar, settings: object) -> None:
    registrar.add_spreadsheet_import(_people())
    registrar.add_spreadsheet_import(_people("admin-people", Role.ADMIN))


PEOPLE = ModuleSpec(name="people", register=_register_people)
CATALOG = (AUDIT, SPREADSHEET_IMPORT, PEOPLE)


def xlsx(*rows: tuple[Any, ...]) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    assert sheet is not None
    for row in rows:
        sheet.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


MIXED = xlsx(("Name", "Age", "Notes"), ("Ann", 31, "x"), ("", 5), ("Nobody", 1), ("Bo", -2))
GOOD = xlsx(("Name", "Age"), ("Ann", 31), ("Bo", 7))


def _upload(
    client: TestClient, action: str, data: bytes, key: str = "people", **form: str
) -> Response:
    files = {"file": ("people.xlsx", data, "application/octet-stream")}
    return client.post(f"{IMPORTS}/{key}/{action}", files=files, data=form, headers=csrf(client))


@pytest.fixture(autouse=True)
def _clear_saved() -> None:
    saved.clear()


@pytest.fixture
def importer(make_client: Callable[..., TestClient]) -> TestClient:
    client = make_client(catalog=CATALOG, modules=["audit", "spreadsheet_import", "people"])
    add_user(client, "alice")
    assert login(client, "alice").status_code == 200
    return client


def test_disabled_module_has_no_routes_and_keeps_the_normal_body_limit(
    make_client: Callable[..., TestClient],
) -> None:
    client = make_client(catalog=CATALOG, modules=["people"])
    add_user(client, "alice")
    login(client, "alice")

    assert client.get(IMPORTS).status_code == 404
    too_big_for_platform = _upload(client, "preview", b"x" * (2 * 1024 * 1024))
    assert error_code(too_big_for_platform) == "BODY_TOO_LARGE"


def test_users_see_only_the_imports_their_role_allows(importer: TestClient) -> None:
    keys = [item["key"] for item in importer.get(IMPORTS).json()["data"]]
    assert "people" in keys
    assert "admin-people" not in keys

    found = importer.get(f"{IMPORTS}/people").json()["data"]
    assert found["columns"][0] == {"key": "name", "header": "Name", "required": True, "hint": ""}
    assert (found["maxFileBytes"], found["maxRows"], found["returnPath"]) == (
        5 * 1024 * 1024,
        5000,
        "/people",
    )
    assert error_code(importer.get(f"{IMPORTS}/admin-people")) == "FORBIDDEN"
    assert error_code(_upload(importer, "preview", GOOD, key="admin-people")) == "FORBIDDEN"
    assert error_code(importer.get(f"{IMPORTS}/missing")) == "IMPORT_NOT_FOUND"
    assert https_client(importer.app).get(IMPORTS).status_code == 401


def test_the_template_has_the_column_headings(importer: TestClient) -> None:
    response = importer.get(f"{IMPORTS}/people/template")

    assert response.status_code == 200
    assert "attachment" in response.headers["content-disposition"]
    sheet = load_workbook(io.BytesIO(response.content)).active
    assert sheet is not None
    assert [cell.value for cell in sheet[1]] == ["Name", "Age"]


def test_preview_checks_every_row_and_saves_nothing(importer: TestClient) -> None:
    response = _upload(importer, "preview", MIXED)

    assert response.status_code == 200
    preview = response.json()["data"]
    assert (preview["totalRows"], preview["validRows"], preview["invalidRows"]) == (4, 1, 3)
    assert preview["ignoredHeaders"] == ["Notes"]
    problems = {row["row"]: row["problems"] for row in preview["rows"]}
    assert problems[2] == []
    assert problems[3] == [{"column": "name", "message": "Required"}]
    assert problems[4] == [{"column": None, "message": "Nobody cannot be imported"}]
    assert [p["column"] for p in problems[5]] == ["age"]
    assert saved == []


def test_commit_saves_once_and_records_one_audit_event(importer: TestClient) -> None:
    preview = _upload(importer, "preview", GOOD).json()["data"]
    other = https_client(importer.app)
    assert login(other, "alice").status_code == 200

    def commit(client: TestClient) -> Response:
        return _upload(
            client, "commit", GOOD, sha256=preview["sha256"], operationId=preview["operationId"]
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        response, concurrent = pool.map(commit, [importer, other])

    assert response.status_code == 200
    assert response.json()["data"] == {"saved": 2, "skipped": 0}
    assert concurrent.json()["data"] == response.json()["data"]
    assert commit(other).json()["data"] == response.json()["data"]
    assert saved == [[Person(name="Ann", age=31), Person(name="Bo", age=7)]]
    app: Any = importer.app
    with app.state.database.session_factory() as session:
        entries = session.scalars(select(AuditEntry)).all()
    imported = [e for e in entries if e.action == "spreadsheet_import.saved"]
    assert len(imported) == 1
    assert json.loads(imported[0].details or "{}")["saved"] == 2


def test_new_review_allows_repeat_but_changed_operation_inputs_conflict(
    importer: TestClient,
) -> None:
    first = _upload(importer, "preview", MIXED).json()["data"]
    second = _upload(importer, "preview", MIXED).json()["data"]
    assert first["operationId"] != second["operationId"]
    for review in (first, second):
        fields = {"operationId": review["operationId"], "sha256": review["sha256"]}
        assert _upload(importer, "commit", MIXED, **fields).status_code == 422
        assert _upload(importer, "commit", MIXED, skipInvalid="true", **fields).status_code == 200
        conflict = _upload(importer, "commit", MIXED, **fields)
        assert (conflict.status_code, error_code(conflict)) == (409, "IMPORT_OPERATION_CONFLICT")
    sha = _upload(importer, "preview", GOOD).json()["data"]["sha256"]
    changed = _upload(importer, "commit", GOOD, sha256=sha, operationId=first["operationId"])
    assert error_code(changed) == "IMPORT_OPERATION_CONFLICT"
    assert _upload(importer, "commit", GOOD, sha256=sha, operationId="invalid").status_code == 422
    assert len(saved) == 2


def test_failed_save_releases_receipt_and_receipts_are_private_to_the_actor(
    importer: TestClient,
) -> None:
    def fail(context: ImportContext, rows: Sequence[Person]) -> None:
        raise RuntimeError("synthetic feature failure")

    app: Any = importer.app
    definitions = app.state.spreadsheet_imports
    preview = _upload(importer, "preview", GOOD).json()["data"]
    fields = {"sha256": preview["sha256"], "operationId": preview["operationId"]}
    definitions["people"] = replace(_people(), save=fail)
    assert _upload(importer, "commit", GOOD, **fields).status_code == 500
    definitions["people"] = _people()
    assert _upload(importer, "commit", GOOD, **fields).status_code == 200
    assert len(saved) == 1
    add_user(importer, "bob")
    assert login(importer, "bob").status_code == 200
    assert _upload(importer, "commit", GOOD, **fields).status_code == 200
    assert len(saved) == 2


def test_rows_with_problems_block_the_import_unless_skipped(importer: TestClient) -> None:
    sha = _upload(importer, "preview", MIXED).json()["data"]["sha256"]

    assert error_code(_upload(importer, "commit", MIXED, sha256=sha)) == "IMPORT_HAS_PROBLEMS"
    assert saved == []
    skipped = _upload(importer, "commit", MIXED, sha256=sha, skipInvalid="true")
    assert skipped.json()["data"] == {"saved": 1, "skipped": 3}
    nothing = xlsx(("Name",), ("Nobody",))
    nothing_sha = _upload(importer, "preview", nothing).json()["data"]["sha256"]
    response = _upload(importer, "commit", nothing, sha256=nothing_sha, skipInvalid="true")
    assert error_code(response) == "IMPORT_NOTHING_TO_SAVE"


def test_commit_refuses_a_file_that_changed_since_the_preview(importer: TestClient) -> None:
    sha = _upload(importer, "preview", GOOD).json()["data"]["sha256"]

    response = _upload(importer, "commit", MIXED, sha256=sha)

    assert (response.status_code, error_code(response)) == (409, "IMPORT_FILE_CHANGED")
    assert _upload(importer, "commit", GOOD, sha256="not-a-hash").status_code == 422
    assert saved == []


def test_uploads_need_csrf_and_rejected_files_explain_why(importer: TestClient) -> None:
    files = {"file": ("people.xlsx", GOOD, "application/octet-stream")}
    assert importer.post(f"{IMPORTS}/people/preview", files=files).status_code == 403

    renamed_csv = _upload(importer, "preview", b"Name,Age\nAnn,31\n")
    assert (renamed_csv.status_code, error_code(renamed_csv)) == (422, "IMPORT_NOT_XLSX")
    assert "Excel Workbook" in renamed_csv.json()["message"]
    # Larger than the platform's 1 MB request limit, still within the import allowance.
    large = _upload(importer, "preview", b"x" * (2 * 1024 * 1024))
    assert error_code(large) == "IMPORT_NOT_XLSX"


def test_files_over_the_module_limit_get_a_clear_413(
    make_client: Callable[..., TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("SPREADSHEET_IMPORT_MAX_FILE_BYTES", str(20 * 1024))
    client = make_client(catalog=CATALOG, modules=["spreadsheet_import", "people"])
    add_user(client, "alice")
    login(client, "alice")

    # Over the module's limit but under the request allowance: refused by the module, with
    # the limit in words.
    response = _upload(client, "preview", b"x" * (30 * 1024))

    assert (response.status_code, error_code(response)) == (413, "IMPORT_TOO_LARGE")
    assert "20 KB" in response.json()["message"]


def test_import_keys_must_be_unique(make_client: Callable[..., TestClient]) -> None:
    def twice(registrar: Registrar, settings: object) -> None:
        registrar.add_spreadsheet_import(_people())
        registrar.add_spreadsheet_import(_people())

    with pytest.raises(ModuleConfigError):
        make_client(catalog=(ModuleSpec(name="twice", register=twice),), modules=["twice"])
