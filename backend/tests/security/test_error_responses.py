"""Error responses never leak internals: no exception text, type, traceback, file path, SQL or
echoed input, whatever the failure. Every error has the standard envelope and a request ID."""

from collections.abc import Callable
from typing import Annotated, Any

import pytest
from fastapi import APIRouter, Depends, HTTPException
from fastapi.testclient import TestClient
from httpx2 import Response
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.platform.constants import REQUEST_ID_HEADER
from app.platform.database import get_session
from app.platform.middleware import SECURITY_HEADERS
from tests.postgres import POSTGRES_URL

ClientFactory = Callable[..., TestClient]
LEAK = "internal-detail-7f3a"
# Things a traceback or driver message would contain.
FORBIDDEN = (
    LEAK,
    "Traceback",
    "RuntimeError",
    "KeyError",
    "OperationalError",
    "ProgrammingError",
    ".py",
    "SELECT",
    "missing_internal_table",
)

failing = APIRouter(prefix="/failing")


class Body(BaseModel):
    count: int


@failing.get("/crash")
def crash() -> None:
    raise RuntimeError(f"{LEAK} at C:\\srv\\app\\settings.py")


@failing.post("/crash")
def crash_on_write(body: Body) -> None:
    raise KeyError(LEAK)


@failing.get("/database")
def database_error(session: Annotated[Session, Depends(get_session)]) -> None:
    # A driver error carries the SQL and the database's own message.
    session.execute(text("SELECT secret FROM missing_internal_table"))


@failing.get("/http-detail")
def http_detail() -> None:
    # Code that puts internals into an HTTPException detail must not reach the client.
    raise HTTPException(status_code=409, detail=f"{LEAK} row locked")


@failing.get("/items/{item_id}")
def item(item_id: int) -> dict[str, int]:
    return {"id": item_id}


@pytest.fixture
def app_client(make_client: ClientFactory) -> TestClient:
    return make_client(routers=(failing,))


def _envelope(response: Response, status: int) -> dict[str, Any]:
    assert response.status_code == status
    assert response.headers["content-type"].startswith("application/json")
    body: dict[str, Any] = response.json()
    assert set(body) >= {"status", "code", "message", "error", "requestId"}
    assert (body["status"], body["code"]) == ("error", status)
    assert body["requestId"] == response.headers[REQUEST_ID_HEADER]
    assert set(body["error"]) >= {"type", "title", "errorCode"}
    for name, value in SECURITY_HEADERS.items():
        assert response.headers[name] == value
    return body


def _assert_nothing_leaks(response: Response) -> None:
    for fragment in FORBIDDEN:
        assert fragment not in response.text
        for value in response.headers.values():
            assert fragment not in value


@pytest.mark.parametrize(
    ("method", "path", "payload", "raised"),
    [
        ("GET", "/api/v1/failing/crash", None, "RuntimeError"),
        ("POST", "/api/v1/failing/crash", {"count": 1}, "KeyError"),
        # A missing table is a coding error, not an outage, so it stays a 500.
        (
            "GET",
            "/api/v1/failing/database",
            None,
            "ProgrammingError" if POSTGRES_URL else "OperationalError",
        ),
    ],
)
def test_unhandled_errors_return_a_generic_500_envelope(
    app_client: TestClient,
    method: str,
    path: str,
    payload: dict[str, int] | None,
    raised: str,
) -> None:
    response = app_client.request(method, path, json=payload)

    body = _envelope(response, 500)
    assert body["message"] == "An unexpected error occurred"
    assert body["error"] == {
        "type": "InternalError",
        "title": "Internal Server Error",
        "errorCode": "INTERNAL_ERROR",
    }
    assert len(body["requestId"]) == 32  # generated, so it can be found in the server log
    _assert_nothing_leaks(response)
    # The intended failure really happened and stays visible to operators, not to the client.
    app: Any = app_client.app
    recorded = app.state.ops.metrics.recent_errors()[0]
    assert (recorded.request_id, recorded.error) == (body["requestId"], raised)


def test_http_exception_detail_is_replaced_by_a_generic_message(app_client: TestClient) -> None:
    response = app_client.get("/api/v1/failing/http-detail")

    body = _envelope(response, 409)
    assert body["message"] == "Conflict"
    _assert_nothing_leaks(response)


def test_wrong_method_is_a_405_envelope_with_allow(app_client: TestClient) -> None:
    response = app_client.delete("/api/v1/failing/crash")

    body = _envelope(response, 405)
    assert body["error"]["errorCode"] == "HTTP_ERROR"
    assert body["error"]["title"] == "Method Not Allowed"
    # Starlette names the methods of the first route that matched the path.
    assert "GET" in response.headers["Allow"]


@pytest.mark.parametrize(
    ("path", "payload", "location"),
    [
        (f"/api/v1/failing/items/{LEAK}", None, ["path", "item_id"]),
        ("/api/v1/failing/crash", {"count": LEAK}, ["body", "count"]),
    ],
)
def test_validation_errors_name_the_field_but_never_echo_the_value(
    app_client: TestClient, path: str, payload: dict[str, str] | None, location: list[str]
) -> None:
    response = app_client.request("POST" if payload else "GET", path, json=payload)

    body = _envelope(response, 422)
    assert body["error"]["errorCode"] == "VALIDATION_FAILED"
    assert [detail["loc"] for detail in body["error"]["details"]] == [location]
    for detail in body["error"]["details"]:
        assert set(detail) == {"loc", "msg", "type"}  # no `input` or `ctx` copied from Pydantic
    assert LEAK not in response.text


def test_a_404_has_the_same_envelope_and_does_not_echo_the_path(app_client: TestClient) -> None:
    response = app_client.get(f"/api/v1/failing/{LEAK}")

    body = _envelope(response, 404)
    assert body["error"]["title"] == "Not Found"
    assert LEAK not in response.text
