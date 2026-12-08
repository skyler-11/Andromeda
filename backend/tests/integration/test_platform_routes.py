from collections.abc import Callable
from pathlib import Path
from typing import Any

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
        "passwordLinks": False,
        "maintenance": {"enabled": False, "message": None, "since": None},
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
    production = make_client(environment="production", rate_limit_enabled=True)
    assert production.get("/api/v1/docs").status_code == 404
    assert make_client(environment="development").get("/api/v1/docs").status_code == 200


@pytest.fixture
def spa_dir(tmp_path: Path) -> Path:
    site = tmp_path / "static"
    (site / "assets").mkdir(parents=True)
    (site / "index.html").write_text("<html>spa</html>")
    (site / "assets" / "app-abc123.js").write_text("console.log(1)")
    (site / "favicon.svg").write_text("<svg/>")
    (site / ".env").write_text("AUTH_SECRET_KEY=leak")
    (tmp_path / "outside.txt").write_text("outside")
    return site


def test_frontend_is_not_served_unless_configured(client: TestClient) -> None:
    assert client.get("/admin/users").status_code == 404


def test_spa_serves_files_and_falls_back_to_index_for_client_routes(
    make_client: ClientFactory, spa_dir: Path
) -> None:
    client = make_client(static_dir=spa_dir)

    root = client.get("/")
    route = client.get("/admin/users")
    asset = client.get("/assets/app-abc123.js")
    icon = client.get("/favicon.svg")

    assert (root.status_code, root.text) == (200, "<html>spa</html>")
    assert (route.status_code, route.text) == (200, "<html>spa</html>")
    assert route.headers["Cache-Control"] == "no-cache"
    assert route.headers["X-Content-Type-Options"] == "nosniff"
    assert (asset.status_code, asset.text) == (200, "console.log(1)")
    assert "immutable" in asset.headers["Cache-Control"]
    assert icon.headers["Cache-Control"] == "no-cache"


def test_spa_keeps_api_errors_and_missing_assets_as_404(
    make_client: ClientFactory, spa_dir: Path
) -> None:
    client = make_client(static_dir=spa_dir)

    api = client.get("/api/v1/does-not-exist")
    other_api = client.get("/api/unknown")

    assert api.status_code == 404
    assert api.json()["error"]["errorCode"] == "HTTP_ERROR"
    assert other_api.status_code == 404
    assert client.get("/assets/missing.js").status_code == 404
    assert client.get("/api/v1/health/live").status_code == 200


@pytest.mark.parametrize("path", ["/.env", "/../outside.txt", "/%2e%2e/outside.txt", "/a/%00b"])
def test_spa_never_serves_dotfiles_or_paths_outside_its_folder(
    make_client: ClientFactory, spa_dir: Path, path: str
) -> None:
    response = make_client(static_dir=spa_dir).get(path)

    assert "leak" not in response.text
    assert "outside" not in response.text


def test_spa_requires_an_index_file(make_client: ClientFactory, tmp_path: Path) -> None:
    with pytest.raises(RuntimeError, match="index.html"):
        make_client(static_dir=tmp_path)


def test_blank_static_dir_setting_disables_spa(make_settings: Callable[..., Any]) -> None:
    assert make_settings(static_dir=" ").static_dir is None
