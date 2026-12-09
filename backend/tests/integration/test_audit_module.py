"""Audit log module: off by default, records platform events atomically when enabled."""

import io
import json
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import select

from app.modules.audit import AUDIT
from app.modules.audit.models import AuditEntry
from app.modules.audit.recorder import DatabaseAuditRecorder
from app.modules.audit.retention import purge_expired
from app.platform.audit import AuditEvent
from app.platform.auth.models import Role
from app.platform.modules import ModuleConfigError, Registrar
from tests.helpers import FakeClock, add_user, csrf, error_code, login

EVENTS = "/api/v1/audit/events"
CATALOG = (AUDIT,)
NEW_USER = {
    "username": "bob",
    "displayName": "Bob",
    "role": "USER",
    "temporaryPassword": "temporary-password-123",
}


def _entries(client: TestClient) -> list[AuditEntry]:
    app: Any = client.app
    with app.state.database.session_factory() as session:
        return list(session.scalars(select(AuditEntry).order_by(AuditEntry.id)).all())


@pytest.fixture
def audited(make_client: Callable[..., TestClient]) -> TestClient:
    return make_client(catalog=CATALOG, modules=["audit"])


def test_disabled_module_records_nothing_and_has_no_routes(
    make_client: Callable[..., TestClient],
) -> None:
    client = make_client(catalog=CATALOG)
    add_user(client, "root", Role.ADMIN)

    assert login(client, "root").status_code == 200
    assert client.get(EVENTS).status_code == 404
    assert _entries(client) == []


def test_sign_in_attempts_are_recorded_with_request_context(audited: TestClient) -> None:
    add_user(audited, "alice")

    login(audited, "nobody")
    login(audited, "alice", "wrong-password")
    response = login(audited, "alice")

    entries = _entries(audited)
    assert [(e.action, e.outcome, e.actor_username) for e in entries] == [
        ("auth.login", "failure", None),
        ("auth.login", "failure", "alice"),
        ("auth.login", "success", "alice"),
    ]
    assert '"username": "nobody"' in (entries[0].details or "")
    assert entries[2].request_id == response.headers["X-Request-ID"]
    assert entries[2].client_ip


def test_admin_changes_are_recorded_only_when_they_commit(audited: TestClient) -> None:
    add_user(audited, "root", Role.ADMIN)
    login(audited, "root")

    created = audited.post("/api/v1/admin/users", json=NEW_USER, headers=csrf(audited))
    duplicate = audited.post("/api/v1/admin/users", json=NEW_USER, headers=csrf(audited))

    assert created.status_code == 201
    assert duplicate.status_code == 409
    creates = [e for e in _entries(audited) if e.action == "users.create"]
    assert len(creates) == 1
    assert creates[0].actor_username == "root"
    assert creates[0].target_type == "user"
    assert creates[0].target_id == str(created.json()["data"]["id"])


def test_admins_can_filter_and_page_the_trail(audited: TestClient) -> None:
    add_user(audited, "root", Role.ADMIN)
    add_user(audited, "alice")
    login(audited, "alice", "wrong-password")
    login(audited, "alice", "wrong-password")
    login(audited, "root")

    page = audited.get(EVENTS, params={"pageSize": 2}).json()["data"]
    assert (page["total"], page["totalPages"], len(page["items"])) == (3, 2, 2)
    assert page["items"][0]["actorUsername"] == "root"  # newest first

    failures = audited.get(EVENTS, params={"outcome": "failure", "actor": "ALI"}).json()["data"]
    assert failures["total"] == 2
    assert failures["items"][0]["details"] == {"reason": "wrong_password"}

    assert audited.get("/api/v1/audit/actions").json()["data"] == ["auth.login"]


def test_trail_requires_an_administrator(audited: TestClient) -> None:
    assert audited.get(EVENTS).status_code == 401

    add_user(audited, "alice")
    login(audited, "alice")
    response = audited.get(EVENTS)
    assert response.status_code == 403
    assert error_code(response) == "FORBIDDEN"


def test_inverted_time_range_is_rejected(audited: TestClient) -> None:
    add_user(audited, "root", Role.ADMIN)
    login(audited, "root")

    response = audited.get(
        EVENTS, params={"since": "2030-01-02T00:00:00Z", "until": "2030-01-01T00:00:00Z"}
    )

    assert response.status_code == 400
    assert error_code(response) == "AUDIT_INVALID_RANGE"

    naive = audited.get(EVENTS, params={"since": "2030-01-01T00:00:00"})
    assert naive.status_code == 422


def test_retention_deletes_only_expired_events(audited: TestClient, clock: FakeClock) -> None:
    app: Any = audited.app
    database = app.state.database
    old, recent = FakeClock(clock.now - timedelta(days=400)), FakeClock(clock.now)
    with database.session_factory() as session:
        DatabaseAuditRecorder(old).record(session, AuditEvent(action="old"))
        DatabaseAuditRecorder(recent).record(session, AuditEvent(action="recent"))
        session.commit()

    assert purge_expired(database, 0, clock) == 0
    assert purge_expired(database, 365, clock) == 1
    assert [entry.action for entry in _entries(audited)] == ["recent"]


def test_only_one_module_may_provide_the_audit_recorder() -> None:
    registrar = Registrar(app=FastAPI(), api_prefix="/api/v1")
    registrar.set_audit_recorder(DatabaseAuditRecorder())

    with pytest.raises(ModuleConfigError, match="audit"):
        registrar.set_audit_recorder(DatabaseAuditRecorder())


def _add_entry(client: TestClient, **fields: Any) -> None:
    app: Any = client.app
    with app.state.database.session_factory() as session:
        values = {
            "occurred_at": app.state.auth.clock(),
            "action": "test.event",
            "outcome": "success",
        }
        session.add(AuditEntry(**(values | fields)))
        session.commit()


def test_superadmins_export_the_filtered_trail_as_csv_or_excel(audited: TestClient) -> None:
    add_user(audited, "root", Role.SUPER_ADMIN)
    _add_entry(audited, actor_username='=HYPERLINK("http://evil")', action="users.create")
    _add_entry(audited, action="other.event")
    login(audited, "root")

    csv = audited.get(f"{EVENTS}/export", params={"action": "users.create"})
    xlsx = audited.get(f"{EVENTS}/export", params={"format": "xlsx"})

    assert csv.headers["content-type"].startswith("text/csv")
    lines = csv.text.lstrip("\ufeff").splitlines()
    assert lines[0].startswith("occurredAt,action,outcome")
    assert len(lines) == 2 and "'=HYPERLINK" in lines[1]  # filtered and formula-safe
    workbook = load_workbook(io.BytesIO(xlsx.content), read_only=True)
    rows = list(workbook["Audit events"].iter_rows(values_only=True))
    # Header, the two events, the sign-in and the CSV export, oldest first.
    assert [row[1] for row in rows[1:]] == [
        "users.create",
        "other.event",
        "auth.login",
        "audit.exported",
    ]
    assert rows[1][4] == '\'=HYPERLINK("http://evil")'
    exported = [e for e in _entries(audited) if e.action == "audit.exported"]
    assert [json.loads(e.details or "{}")["format"] for e in exported] == ["csv", "xlsx"]


def test_purging_the_trail_is_confirmed_superadmin_only_and_itself_audited(
    audited: TestClient, clock: FakeClock
) -> None:
    add_user(audited, "root", Role.SUPER_ADMIN)
    add_user(audited, "admin", Role.ADMIN)
    _add_entry(audited, occurred_at=clock() - timedelta(days=400))
    _add_entry(audited, occurred_at=clock() - timedelta(days=10))
    login(audited, "admin")
    cutoff = (clock() - timedelta(days=365)).isoformat()
    denied = audited.post(
        f"{EVENTS}/purge", json={"before": cutoff, "confirm": "DELETE"}, headers=csrf(audited)
    )
    login(audited, "root")

    unconfirmed = audited.post(
        f"{EVENTS}/purge", json={"before": cutoff, "confirm": "delete"}, headers=csrf(audited)
    )
    future = (clock() + timedelta(days=1)).isoformat()
    too_late = audited.post(
        f"{EVENTS}/purge", json={"before": future, "confirm": "DELETE"}, headers=csrf(audited)
    )
    purged = audited.post(
        f"{EVENTS}/purge", json={"before": cutoff, "confirm": "DELETE"}, headers=csrf(audited)
    )

    assert denied.status_code == 403
    assert error_code(unconfirmed) == "AUDIT_PURGE_NOT_CONFIRMED"
    assert error_code(too_late) == "AUDIT_PURGE_FUTURE"
    assert purged.json()["data"] == {"deleted": 1}
    actions = [e.action for e in _entries(audited)]
    assert "audit.purged" in actions and len([a for a in actions if a == "test.event"]) == 1
