from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app.platform.constants import REQUEST_ID_HEADER
from app.platform.middleware import SECURITY_HEADERS
from app.platform.version import PLATFORM_VERSION
from app.version import APP_VERSION
from tests.demo_module import DEMO

ClientFactory = Callable[..., TestClient]


def test_live_returns_success_envelope_with_request_id_and_security_headers(
    client: TestClient,
) -> None:
    response = client.get("/api/v1/health/live")

    assert response.status_code == 200
    assert response.json() == {
        "status": "success",
        "code": 200,
        "message": "Service is running",
        "data": {"status": "up"},
    }
    assert len(response.headers[REQUEST_ID_HEADER]) == 32
    for name, value in SECURITY_HEADERS.items():
        assert response.headers[name] == value


def test_ready_reports_database_up(client: TestClient) -> None:
    response = client.get("/api/v1/health/ready")

    assert response.status_code == 200
    assert response.json()["data"] == {"status": "up", "checks": {"database": "up"}}


def test_ready_returns_503_envelope_when_database_is_down(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(client.app.state.database, "ping", lambda: False)  # type: ignore[attr-defined]

    response = client.get("/api/v1/health/ready")

    body = response.json()
    assert response.status_code == 503
    assert body["status"] == "error"
    assert body["code"] == 503
    assert body["error"]["errorCode"] == "NOT_READY"
    assert body["requestId"] == response.headers[REQUEST_ID_HEADER]


def test_meta_lists_no_modules_by_default(client: TestClient) -> None:
    data = client.get("/api/v1/meta").json()["data"]

    assert data == {
        "name": "Andromeda",
        "shortName": "andromeda",
        "version": APP_VERSION,
        "platformVersion": PLATFORM_VERSION,
        "modules": [],
        "auth": {"csrfCookie": "andromeda_csrf", "csrfHeader": "X-CSRF-Token"},
    }


def test_valid_incoming_request_id_is_echoed(client: TestClient) -> None:
    response = client.get("/api/v1/health/live", headers={REQUEST_ID_HEADER: "abc-123.X_y"})

    assert response.headers[REQUEST_ID_HEADER] == "abc-123.X_y"


@pytest.mark.parametrize("bad_id", ["has space", "x" * 65, "line\tbreak", "<script>"])
def test_unsafe_incoming_request_id_is_replaced(client: TestClient, bad_id: str) -> None:
    response = client.get("/api/v1/health/live", headers={REQUEST_ID_HEADER: bad_id})

    assert response.headers[REQUEST_ID_HEADER] != bad_id
    assert len(response.headers[REQUEST_ID_HEADER]) == 32


def test_unknown_route_returns_404_error_envelope(client: TestClient) -> None:
    response = client.get("/api/v1/does-not-exist")

    body = response.json()
    assert response.status_code == 404
    assert body["message"] == "The requested resource was not found"
    assert body["error"] == {"type": "HTTPError", "title": "Not Found", "errorCode": "HTTP_ERROR"}
    assert body["requestId"] == response.headers[REQUEST_ID_HEADER]


def test_validation_error_envelope_does_not_echo_input(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("DEMO_PORT", "1")
    monkeypatch.setenv("DEMO_SECRET", "s")
    client = make_client(catalog=(DEMO,), modules=["demo"])

    response = client.get("/api/v1/demo/square", params={"value": "not-a-number-secret"})

    body = response.json()
    assert response.status_code == 422
    assert body["error"]["errorCode"] == "VALIDATION_FAILED"
    assert body["error"]["details"][0]["loc"] == ["query", "value"]
    assert "not-a-number-secret" not in response.text


def test_unhandled_error_returns_generic_500_with_headers(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("DEMO_PORT", "1")
    monkeypatch.setenv("DEMO_SECRET", "s")
    client = make_client(catalog=(DEMO,), modules=["demo"])

    response = client.get("/api/v1/demo/boom", headers={REQUEST_ID_HEADER: "trace-500"})

    body = response.json()
    assert response.status_code == 500
    assert body["message"] == "An unexpected error occurred"
    assert body["requestId"] == "trace-500"
    assert response.headers[REQUEST_ID_HEADER] == "trace-500"
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert "internal detail" not in response.text


def test_docs_are_disabled_in_production(make_client: ClientFactory) -> None:
    assert make_client(environment="production").get("/api/v1/docs").status_code == 404
    assert make_client(environment="development").get("/api/v1/docs").status_code == 200
