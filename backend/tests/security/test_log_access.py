"""The server log endpoints read and delete only the app's own log files.

No log route takes a file name: the files come from APP_LOG_DIR and the app's short name. The
structural test keeps it that way; the others prove smuggled parameters and look-alike files are
ignored.
"""

import json
import logging
import os
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.platform.auth.models import Role
from app.platform.ops import log_stream
from tests.helpers import add_user, csrf, https_client, login

ClientFactory = Callable[..., TestClient]
LOGS = "/api/v1/admin/logs"
SECRET = "SECRET-OUTSIDE-THE-LOG-FILES"
# Every input the log routes accept today. A new one must be reviewed for path handling first.
ALLOWED_INPUTS = {
    f"GET {LOGS}": {"level", "search", "requestId", "limit"},
    f"GET {LOGS}/files": set(),
    f"GET {LOGS}/export": {"since", "until", "level", "format"},
    f"POST {LOGS}/purge": {"before", "confirm"},
    f"GET {LOGS}/stream": {"level"},
}
SMUGGLED = {
    "file": "../secret.log",
    "name": "..\\secret.log",
    "path": "/etc/passwd",
    "filename": "%2e%2e%2fsecret.log",
    "log": "C:\\Windows\\win.ini",
}


def _secret_line() -> str:
    entry = {"timestamp": "2030-01-01T08:00:00Z", "level": "critical", "event": SECRET}
    return json.dumps(entry) + "\n"


@pytest.fixture
def logs(make_client: ClientFactory, tmp_path: Path) -> tuple[TestClient, Path]:
    folder = tmp_path / "logs"
    folder.mkdir()
    client = make_client(log_dir=folder, log_level="INFO")
    # Neighbours a careless path join or glob could reach.
    (tmp_path / "secret.log").write_text(_secret_line(), encoding="utf-8")
    (tmp_path / "andromeda.log.1").write_text(_secret_line(), encoding="utf-8")
    for name in ("andromeda.log.bak", "andromeda.log.1.gz", "other.log", "andromeda.logx.1"):
        (folder / name).write_text(_secret_line(), encoding="utf-8")
    (folder / "andromeda.log.2").write_text(
        json.dumps({"level": "info", "event": "rotated entry"}) + "\n", encoding="utf-8"
    )
    logging.getLogger("app.test").warning("active entry")
    for handler in logging.getLogger().handlers:
        handler.flush()
    add_user(client, "root", Role.SUPER_ADMIN)
    root = https_client(client.app)
    assert login(root, "root").status_code == 200
    return root, tmp_path


def test_log_routes_accept_no_file_or_path_input(make_client: ClientFactory) -> None:
    schema = make_client().get("/api/v1/openapi.json").json()
    found: dict[str, set[str]] = {}
    for path, operations in schema["paths"].items():
        if not path.startswith(LOGS):
            continue
        assert "{" not in path  # no path parameters either
        for method, operation in operations.items():
            names = {p["name"] for p in operation.get("parameters", [])}
            body = operation.get("requestBody", {}).get("content", {}).get("application/json")
            if body:
                reference = body["schema"]["$ref"].rsplit("/", 1)[-1]
                names |= set(schema["components"]["schemas"][reference]["properties"])
            found[f"{method.upper()} {path}"] = names

    assert found == ALLOWED_INPUTS


def test_smuggled_file_parameters_are_ignored_by_every_read(
    logs: tuple[TestClient, Path], monkeypatch: pytest.MonkeyPatch
) -> None:
    root, _ = logs
    monkeypatch.setattr(log_stream, "LIFETIME_SECONDS", 0.2)
    monkeypatch.setattr(log_stream, "POLL_SECONDS", 0.05)

    responses = {
        "tail": root.get(LOGS, params={**SMUGGLED, "level": "debug"}),
        "files": root.get(f"{LOGS}/files", params=SMUGGLED),
        "csv": root.get(f"{LOGS}/export", params=SMUGGLED),
        "jsonl": root.get(f"{LOGS}/export", params={**SMUGGLED, "format": "jsonl"}),
        "stream": root.get(f"{LOGS}/stream", params=SMUGGLED),
    }

    for name, response in responses.items():
        assert response.status_code == 200, name
        assert SECRET not in response.text, name
    assert "active entry" in responses["tail"].text
    assert "rotated entry" in responses["csv"].text
    files = [f["name"] for f in responses["files"].json()["data"]["files"]]
    assert files == ["andromeda.log", "andromeda.log.2"]


def test_purge_deletes_only_old_rotated_files_in_the_log_folder(
    logs: tuple[TestClient, Path],
) -> None:
    root, base = logs
    old = (datetime.now(UTC) - timedelta(days=40)).timestamp()
    every_file = [p for p in base.rglob("*") if p.is_file() and ".db" not in p.name]
    for path in every_file:
        os.utime(path, (old, old))
    body: dict[str, Any] = {
        "before": (datetime.now(UTC) - timedelta(days=30)).isoformat(),
        "confirm": "DELETE",
        "files": ["../secret.log", "../andromeda.log.1", "other.log"],
    }

    response = root.post(f"{LOGS}/purge", json=body, headers=csrf(root))

    assert response.status_code == 200
    assert response.json()["data"]["deleted"] == ["andromeda.log.2"]
    survivors = {p.relative_to(base).as_posix() for p in every_file if p.exists()}
    assert survivors == {
        "secret.log",
        "andromeda.log.1",
        "logs/andromeda.log",
        "logs/andromeda.log.bak",
        "logs/andromeda.log.1.gz",
        "logs/other.log",
        "logs/andromeda.logx.1",
    }
