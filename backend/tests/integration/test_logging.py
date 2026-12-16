"""Logging: one JSON shape for app and library lines, an access line per request, a rotating file,
browser error reports, and the log read-back for System Health."""

import json
import logging
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.platform.auth.models import Role
from tests.helpers import add_user, https_client, login

ClientFactory = Callable[..., TestClient]


def _lines(log_dir: Path) -> list[dict[str, Any]]:
    for handler in logging.getLogger().handlers:
        handler.flush()
    text = (log_dir / "andromeda.log").read_text(encoding="utf-8")
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def test_requests_are_logged_once_by_route_with_the_user(
    make_client: ClientFactory, tmp_path: Path
) -> None:
    client = make_client(log_dir=tmp_path, log_level="INFO")
    user_id = add_user(client, "alice", Role.ADMIN)
    login(client)

    client.get("/api/v1/admin/users", params={"search": "secret-search-term"})

    access = [line for line in _lines(tmp_path) if line["event"] == "http_request"]
    listed = next(line for line in access if line["route"] == "/api/v1/admin/users")
    assert (listed["method"], listed["status"], listed["user_id"]) == ("GET", 200, user_id)
    assert (listed["user"], listed["client_ip"]) == ("alice", "testclient")
    assert listed["request_id"]
    assert listed["level"] == "info"
    assert "secret-search-term" not in json.dumps(access)  # no query strings


def test_a_server_without_log_settings_keeps_a_log_file_in_logs(
    make_client: ClientFactory, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("APP_LOG_DIR")
    monkeypatch.chdir(tmp_path)
    client = make_client(log_level="INFO")
    add_user(client, "root", Role.SUPER_ADMIN)
    login(client, "root")

    client.get("/api/v1/admin/users")

    assert any(line["event"] == "http_request" for line in _lines(tmp_path / "logs"))
    logs = client.get("/api/v1/admin/logs").json()["data"]
    assert logs["available"] is True


def test_library_loggers_use_the_same_json_shape(
    make_client: ClientFactory, tmp_path: Path
) -> None:
    make_client(log_dir=tmp_path, log_level="INFO")

    logging.getLogger("uvicorn.error").info("Uvicorn says hello")

    line = next(item for item in _lines(tmp_path) if item["event"] == "Uvicorn says hello")
    assert (line["level"], line["logger"], line["app"]) == ("info", "uvicorn.error", "andromeda")
    assert line["timestamp"].endswith("Z")


def test_browser_errors_are_logged_and_superadmins_can_read_the_log(
    make_client: ClientFactory, tmp_path: Path
) -> None:
    client = make_client(log_dir=tmp_path, log_level="INFO")
    report = {
        "kind": "render",
        "message": "Cannot read properties of undefined",
        "path": "/requests/7?tab=x#y",
        "stack": "at RequestDetail (RequestDetail.view.tsx:42)",
    }
    reported = client.post("/api/v1/client-errors", json=report, headers={"X-Request-ID": "br-1"})
    assert reported.status_code == 202
    add_user(client, "root", Role.SUPER_ADMIN)
    add_user(client, "admin", Role.ADMIN)
    root, admin = https_client(client.app), https_client(client.app)
    login(root, "root")
    login(admin, "admin")

    tail = root.get("/api/v1/admin/logs", params={"level": "warning"}).json()["data"]

    assert admin.get("/api/v1/admin/logs").status_code == 403
    assert tail["available"] is True
    assert {entry["level"] for entry in tail["entries"]} <= {"warning", "error", "critical"}
    error = next(entry for entry in tail["entries"] if entry["event"] == "client_error")
    assert error["requestId"] == "br-1"
    assert error["fields"]["path"] == "/requests/7"
    assert error["fields"]["kind"] == "render"
    found = root.get("/api/v1/admin/logs", params={"requestId": "br-1", "level": "debug"})
    # The report and the access line of the request that carried it.
    events = [e["event"] for e in found.json()["data"]["entries"]]
    assert events == ["http_request", "client_error"]


def test_without_a_log_folder_the_viewer_says_so(make_client: ClientFactory) -> None:
    client = make_client()
    add_user(client, "root", Role.SUPER_ADMIN)
    login(client, "root")

    tail = client.get("/api/v1/admin/logs").json()["data"]

    assert tail == {"available": False, "file": None, "entries": []}


def test_the_log_file_rotates_by_size(make_client: ClientFactory, tmp_path: Path) -> None:
    make_client(log_dir=tmp_path, log_level="INFO", log_file_max_mb=1, log_file_backups=2)
    log = logging.getLogger("app.test")

    for _ in range(3500):
        log.info("x" * 1000)
    for handler in logging.getLogger().handlers:
        handler.flush()

    names = sorted(path.name for path in tmp_path.glob("andromeda.log*"))
    assert names == ["andromeda.log", "andromeda.log.1", "andromeda.log.2"]
