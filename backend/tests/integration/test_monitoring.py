"""Monitoring endpoints: metrics, dependency health, alerts with email, Web Vitals, and server log
export, retention and live stream."""

import json
import logging
import os
import time
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.modules.audit import AUDIT
from app.modules.audit.models import AuditEntry
from app.modules.email import EMAIL
from app.modules.email.models import OutboxEmail
from app.platform.auth.models import Role
from app.platform.ops import log_stream
from app.platform.ops.alert_rules import Finding
from app.platform.ops.constants import JOB_MONITOR
from tests.helpers import add_user, csrf, error_code, https_client, login
from tests.integration.test_email_module import SMTP_ENV

ClientFactory = Callable[..., TestClient]
METRICS = "/api/v1/admin/metrics"
ALERTS = "/api/v1/admin/alerts"
NOW = datetime(2030, 1, 1, 9, 0, tzinfo=UTC)


def _signed_in(client: TestClient, username: str, role: Role) -> TestClient:
    add_user(client, username, role)
    signed_in = https_client(client.app)
    assert login(signed_in, username).status_code == 200
    return signed_in


def _after_first_monitor_run(client: TestClient) -> Any:
    """The monitor runs once at startup; wait so it cannot race the test's own alert changes."""
    app: Any = client.app
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        job = next(j for j in app.state.ops.jobs.snapshot() if j.name == JOB_MONITOR)
        if job.last_success_at or job.last_failure_at:
            assert job.last_failure_at is None, job.last_error
            return app
        time.sleep(0.05)
    raise AssertionError("the monitor job did not run")


def _rows(client: TestClient, model: Any) -> list[Any]:
    app: Any = client.app
    with app.state.database.session_factory() as session:
        return list(session.scalars(select(model).order_by(model.id)).all())


def test_metrics_report_traffic_runtime_and_dependencies_to_superadmins_only(
    make_client: ClientFactory,
) -> None:
    client = make_client(monitor_interval_seconds=300)
    root = _signed_in(client, "root", Role.SUPER_ADMIN)
    admin = _signed_in(client, "admin", Role.ADMIN)
    _after_first_monitor_run(client)
    root.get("/api/v1/dashboard")

    for _ in range(3):
        metrics = root.get(METRICS)  # polling is not counted as traffic
    checked = root.post("/api/v1/admin/metrics/health-checks", headers=csrf(root))

    assert admin.get(METRICS).status_code == 403
    data = metrics.json()["data"]
    assert data["recent"]["requests"] >= 1
    assert data["recent"]["requests"] == data["hour"]["requests"]
    assert len(data["traffic"]) == 60
    assert data["runtime"]["memoryMb"] > 0 and data["runtime"]["workerThreadsLimit"] > 0
    assert data["runtimeHistory"]  # sampled by the monitor
    assert data["openAlerts"] == 0
    database = next(d for d in checked.json()["data"] if d["name"] == "Database")
    assert (database["up"], database["critical"]) == (True, True)


def test_alerts_open_escalate_resolve_and_email_each_change_once(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    for key, value in SMTP_ENV.items():
        monkeypatch.setenv(key, value)
    client = make_client(
        catalog=(EMAIL, AUDIT),
        modules=["email", "audit"],
        monitor_interval_seconds=300,
        alert_emails="ops@example.test",
        public_url="https://app.example.test",
    )
    root = _signed_in(client, "root", Role.SUPER_ADMIN)
    alerts = _after_first_monitor_run(client).state.ops.alerts
    warning = Finding("memory", "warning", "Memory is high", "1100 MB")

    alerts.apply([warning], NOW)
    alerts.apply([warning], NOW + timedelta(minutes=1))  # unchanged: no second email
    alerts.apply([Finding("memory", "critical", "Memory is very high", "1600 MB")], NOW)
    listed = root.get(ALERTS).json()["data"]
    alert_id = listed["items"][0]["id"]
    acknowledged = root.post(f"{ALERTS}/{alert_id}/acknowledge", headers=csrf(root))
    alerts.apply([], NOW + timedelta(minutes=5))

    assert (listed["total"], listed["notify"]) == (1, ["ops@example.test"])
    assert listed["items"][0]["severity"] == "critical"
    assert acknowledged.json()["data"]["acknowledgedBy"] == "root"
    # Only this alert: the monitor also reports the test mail server, which does not exist.
    sent = [e for e in _rows(client, OutboxEmail) if "Memory" in e.subject]
    subjects = [email.subject for email in sent]
    assert subjects == [
        "Andromeda WARNING: Memory is high",
        "Andromeda CRITICAL: Memory is very high",
        "Andromeda RESOLVED: Memory is very high",
    ]
    assert "https://app.example.test/admin/system?tab=alerts" in sent[0].body_text
    assert root.get(ALERTS).json()["data"]["total"] == 0  # open only by default
    history = root.get(ALERTS, params={"status": "all"}).json()["data"]["items"]
    assert history[0]["status"] == "resolved"
    audit = [e.action for e in _rows(client, AuditEntry)]
    assert "system.alert_acknowledged" in audit
    missing = root.post(f"{ALERTS}/999/acknowledge", headers=csrf(root))
    assert (missing.status_code, error_code(missing)) == (404, "ALERT_NOT_FOUND")


def test_browsers_report_web_vitals_without_signing_in(make_client: ClientFactory) -> None:
    client = make_client()
    batch = {"items": [{"name": "LCP", "value": 1200, "page": "/requests/12?x=1"}]}

    accepted = client.post("/api/v1/client-metrics", json=batch)
    invalid = client.post(
        "/api/v1/client-metrics", json={"items": [{"name": "FID", "value": 1, "page": "/"}]}
    )
    root = _signed_in(client, "root", Role.SUPER_ADMIN)

    assert (accepted.status_code, invalid.status_code) == (202, 422)
    vitals = root.get(METRICS).json()["data"]["vitals"]
    assert vitals == [
        {"page": "/requests/:id", "name": "LCP", "count": 1, "p75": 1200, "rating": "good"}
    ]


def _flush() -> None:
    for handler in logging.getLogger().handlers:
        handler.flush()


def _age(path: Path, days: int) -> None:
    stamp = (datetime.now(UTC) - timedelta(days=days)).timestamp()
    os.utime(path, (stamp, stamp))


@pytest.fixture
def logged(make_client: ClientFactory, tmp_path: Path) -> tuple[TestClient, TestClient, Path]:
    client = make_client(catalog=(AUDIT,), modules=["audit"], log_dir=tmp_path, log_level="INFO")
    root = _signed_in(client, "root", Role.SUPER_ADMIN)
    return client, root, tmp_path


def test_log_export_spans_rotated_files_filters_and_neutralises_formulas(
    logged: tuple[TestClient, TestClient, Path],
) -> None:
    client, root, folder = logged
    older = {"timestamp": "2029-12-31T08:00:00Z", "level": "error", "event": "=cmd|' /C calc'!A0"}
    (folder / "andromeda.log.1").write_text(json.dumps(older) + "\n", encoding="utf-8")
    logging.getLogger("app.test").warning("recent warning")
    _flush()

    csv = root.get("/api/v1/admin/logs/export", params={"level": "warning"})
    jsonl = root.get(
        "/api/v1/admin/logs/export",
        params={
            "format": "jsonl",
            "since": "2029-12-31T00:00:00Z",
            "until": "2030-01-01T00:00:00Z",
            "level": "warning",
        },
    )
    backwards = root.get(
        "/api/v1/admin/logs/export",
        params={"since": "2030-01-02T00:00:00Z", "until": "2030-01-01T00:00:00Z"},
    )

    assert csv.headers["content-type"].startswith("text/csv")
    assert "attachment" in csv.headers["content-disposition"]
    body = csv.text
    assert body.index("'=cmd") < body.index("recent warning")  # oldest file first, escaped
    assert [json.loads(line)["event"] for line in jsonl.text.splitlines()] == [older["event"]]
    assert (backwards.status_code, error_code(backwards)) == (400, "INVALID_RANGE")
    assert "system.logs_exported" in [e.action for e in _rows(client, AuditEntry)]


def test_purging_logs_needs_confirmation_and_keeps_the_active_file(
    logged: tuple[TestClient, TestClient, Path],
) -> None:
    client, root, folder = logged
    logging.getLogger("app.test").warning("active")
    _flush()
    old, recent = folder / "andromeda.log.2", folder / "andromeda.log.1"
    old.write_text("x\n", encoding="utf-8")
    recent.write_text("y\n", encoding="utf-8")
    _age(old, 40)
    _age(folder / "andromeda.log", 40)  # even when old, the active file stays
    before = (datetime.now(UTC) - timedelta(days=30)).isoformat()

    unconfirmed = root.post(
        "/api/v1/admin/logs/purge", json={"before": before, "confirm": "yes"}, headers=csrf(root)
    )
    files = root.get("/api/v1/admin/logs/files").json()["data"]
    purged = root.post(
        "/api/v1/admin/logs/purge", json={"before": before, "confirm": "DELETE"}, headers=csrf(root)
    )

    assert error_code(unconfirmed) == "PURGE_NOT_CONFIRMED"
    assert [(f["name"], f["active"]) for f in files["files"]] == [
        ("andromeda.log", True),
        ("andromeda.log.1", False),
        ("andromeda.log.2", False),
    ]
    assert purged.json()["data"]["deleted"] == ["andromeda.log.2"]
    assert sorted(p.name for p in folder.glob("andromeda.log*")) == [
        "andromeda.log",
        "andromeda.log.1",
    ]
    assert "system.logs_purged" in [e.action for e in _rows(client, AuditEntry)]


def test_the_live_log_stream_is_server_sent_events_for_superadmins(
    logged: tuple[TestClient, TestClient, Path], monkeypatch: pytest.MonkeyPatch
) -> None:
    client, root, _ = logged
    admin = _signed_in(client, "admin", Role.ADMIN)
    # A short lifetime so the response ends; the browser would reconnect.
    monkeypatch.setattr(log_stream, "LIFETIME_SECONDS", 0.3)
    monkeypatch.setattr(log_stream, "POLL_SECONDS", 0.05)

    stream = root.get("/api/v1/admin/logs/stream")

    assert admin.get("/api/v1/admin/logs/stream").status_code == 403
    assert stream.headers["content-type"].startswith("text/event-stream")
    assert stream.headers["cache-control"] == "no-cache"
    assert stream.text.startswith("retry: 3000\nevent: ready")
    assert stream.text.rstrip().endswith('data: {"reason": "lifetime"}')
    routes = {route.route for route in client.app.state.ops.metrics.routes()}  # type: ignore[attr-defined]
    assert "/api/v1/admin/logs/stream" not in routes  # minutes-long, so not a timing


def test_without_a_log_folder_export_purge_and_stream_say_so(make_client: ClientFactory) -> None:
    client = make_client()
    root = _signed_in(client, "root", Role.SUPER_ADMIN)

    responses = [
        root.get("/api/v1/admin/logs/export"),
        root.get("/api/v1/admin/logs/stream"),
        root.post(
            "/api/v1/admin/logs/purge",
            json={"before": NOW.isoformat(), "confirm": "DELETE"},
            headers=csrf(root),
        ),
    ]

    assert [error_code(r) for r in responses] == ["LOGS_UNAVAILABLE"] * 3
    assert root.get("/api/v1/admin/logs/files").json()["data"] == {"available": False, "files": []}
