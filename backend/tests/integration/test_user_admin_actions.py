"""Account deletion, bulk actions and list export for administrators."""

import csv
import io
import json
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import func, select

from app.features.requests.models import Request
from app.modules.audit import AUDIT
from app.modules.audit.models import AuditEntry
from app.platform.auth import management
from app.platform.auth.constants import AuthMessages
from app.platform.auth.models import AuthSession, Role, User
from tests.helpers import FakeClock, add_user, csrf, error_code, login

USERS = "/api/v1/admin/users"
BULK = f"{USERS}/bulk"
EXPORT = f"{USERS}/export"


@pytest.fixture
def audited(make_client: Callable[..., TestClient]) -> TestClient:
    return make_client(catalog=(AUDIT,), modules=["audit"])


def _admin(client: TestClient, role: Role = Role.ADMIN, name: str = "manager") -> int:
    user_id = add_user(client, name, role)
    assert login(client, name).status_code == 200
    return user_id


def _session(client: TestClient) -> Any:
    app: Any = client.app
    return app.state.database.session_factory()


def _user(client: TestClient, user_id: int) -> User | None:
    with _session(client) as session:
        user: User | None = session.get(User, user_id)
        return user


def _audit(client: TestClient, action: str) -> list[AuditEntry]:
    with _session(client) as session:
        query = select(AuditEntry).where(AuditEntry.action == action).order_by(AuditEntry.id)
        return list(session.scalars(query).all())


def _details(entry: AuditEntry) -> dict[str, Any]:
    details: dict[str, Any] = json.loads(entry.details or "{}")
    return details


def _delete(client: TestClient, user_id: int) -> Any:
    return client.delete(f"{USERS}/{user_id}", headers=csrf(client))


def _add_request(client: TestClient, requester_id: int, clock: FakeClock) -> None:
    with _session(client) as session:
        session.add(
            Request(
                title="Laptop",
                details="New laptop",
                category="equipment",
                status="pending",
                requester_id=requester_id,
                created_at=clock.now,
                updated_at=clock.now,
            )
        )
        session.commit()


# --- Delete -------------------------------------------------------------------------------------


def test_never_signed_in_account_is_hard_deleted(audited: TestClient) -> None:
    _admin(audited)
    alice = add_user(audited, "alice")

    response = _delete(audited, alice)

    assert response.status_code == 200
    assert response.json()["data"] == {"outcome": "deleted"}
    assert response.json()["message"] == AuthMessages.USER_DELETED
    assert _user(audited, alice) is None
    (entry,) = _audit(audited, "users.delete")
    assert _details(entry) == {"username": "alice", "outcome": "deleted", "references": None}


def test_account_that_signed_in_is_anonymised(audited: TestClient, clock: FakeClock) -> None:
    alice = add_user(audited, "alice", email="alice@example.com")
    assert login(audited, "alice").status_code == 200
    audited.cookies.clear()
    _admin(audited)

    response = _delete(audited, alice)

    assert response.status_code == 200
    assert response.json()["data"] == {"outcome": "anonymised"}
    assert response.json()["message"] == AuthMessages.USER_ANONYMISED
    user = _user(audited, alice)
    assert user is not None
    assert user.username == f"deleted-{alice}"
    assert (user.display_name, user.email, user.is_active) == ("Deleted user", None, False)
    assert user.deleted_at == clock.now
    assert user.password_hash == "!deleted"
    with _session(audited) as session:
        sessions = session.scalar(
            select(func.count()).select_from(AuthSession).where(AuthSession.user_id == alice)
        )
    assert sessions == 0
    # The earlier sign-in is still attributed to the original name.
    assert [e.actor_username for e in _audit(audited, "auth.login")][0] == "alice"
    (entry,) = _audit(audited, "users.delete")
    assert _details(entry) == {"username": "alice", "outcome": "anonymised", "references": None}

    # Hidden, unmanageable and unable to sign in under either name.
    assert "alice" not in audited.get(USERS).text
    assert f"deleted-{alice}" not in audited.get(USERS).text
    for method, path in [
        ("PATCH", f"{USERS}/{alice}"),
        ("POST", f"{USERS}/{alice}/unlock"),
        ("GET", f"{USERS}/{alice}/sessions"),
        ("DELETE", f"{USERS}/{alice}"),
    ]:
        kwargs: dict[str, Any] = {"json": {"isActive": True}} if method == "PATCH" else {}
        response = audited.request(method, path, headers=csrf(audited), **kwargs)
        assert response.status_code == 404, (method, path)
    audited.cookies.clear()
    assert login(audited, "alice").status_code == 401
    assert login(audited, f"deleted-{alice}").status_code == 401


def test_account_referenced_by_a_feature_is_anonymised(
    audited: TestClient, clock: FakeClock
) -> None:
    _admin(audited)
    alice = add_user(audited, "alice")
    _add_request(audited, alice, clock)

    response = _delete(audited, alice)

    assert response.json()["data"] == {"outcome": "anonymised"}
    assert _user(audited, alice) is not None
    with _session(audited) as session:
        assert session.scalar(select(func.count()).select_from(Request)) == 1
    (entry,) = _audit(audited, "users.delete")
    assert _details(entry)["references"] == "requests"


def test_cannot_delete_yourself(client: TestClient) -> None:
    _admin(client, Role.SUPER_ADMIN, "root")
    manager = _admin(client)

    response = _delete(client, manager)

    assert response.status_code == 409
    assert error_code(response) == "USER_IS_SELF"
    assert _user(client, manager) is not None


def test_cannot_delete_the_last_super_admin(client: TestClient) -> None:
    root = _admin(client, Role.SUPER_ADMIN, "root")

    response = _delete(client, root)

    assert response.status_code == 409
    assert error_code(response) == "LAST_SUPER_ADMIN"


def test_super_admin_can_delete_another_super_admin(client: TestClient) -> None:
    _admin(client, Role.SUPER_ADMIN, "root")
    other = add_user(client, "other", Role.SUPER_ADMIN)

    assert _delete(client, other).json()["data"] == {"outcome": "deleted"}


def test_admin_cannot_delete_other_admins(client: TestClient) -> None:
    _admin(client)
    peer = add_user(client, "peer", Role.ADMIN)

    response = _delete(client, peer)

    assert response.status_code == 404
    assert error_code(response) == "USER_NOT_FOUND"
    assert _user(client, peer) is not None


def test_delete_requires_csrf_and_an_admin(client: TestClient) -> None:
    alice = add_user(client, "alice")
    assert client.delete(f"{USERS}/{alice}").status_code == 401
    add_user(client, "bob")
    login(client, "bob")
    assert _delete(client, alice).status_code == 403
    client.cookies.clear()
    _admin(client)
    response = client.delete(f"{USERS}/{alice}")
    assert response.status_code == 403
    assert error_code(response) == "CSRF_FAILED"
    assert _user(client, alice) is not None


def test_delete_uses_the_sensitive_rate_limit(make_client: Callable[..., TestClient]) -> None:
    client = make_client(rate_limit_enabled=True, auth={"sensitive_rate_per_minute": 1})
    _admin(client)
    first, second = add_user(client, "alice"), add_user(client, "bob")

    assert _delete(client, first).status_code == 200
    assert _delete(client, second).status_code == 429


def test_deleted_usernames_are_reserved(client: TestClient) -> None:
    _admin(client)
    body = {"username": "deleted-7", "displayName": "X", "role": "USER", "password": "x" * 20}
    response = client.post(USERS, json=body, headers=csrf(client))
    assert response.status_code == 422


def test_dashboard_counts_skip_deleted_accounts(client: TestClient) -> None:
    _admin(client)
    alice = add_user(client, "alice", last_login_at=None)
    add_user(client, "bob")
    with _session(client) as session:
        user = session.get(User, alice)
        user.last_login_at = user.created_at
        session.commit()
    _delete(client, alice)

    cards = {c["key"]: c for c in client.get("/api/v1/dashboard").json()["data"]["cards"]}
    assert cards["accounts"]["value"] == 1


# --- Bulk ---------------------------------------------------------------------------------------


def test_bulk_reports_each_account_and_audits_each_change(audited: TestClient) -> None:
    manager = _admin(audited)
    alice = add_user(audited, "alice")
    bob = add_user(audited, "bob", is_active=False)
    peer = add_user(audited, "peer", Role.ADMIN)

    response = audited.post(
        BULK,
        json={"action": "deactivate", "userIds": [bob, 999, alice, peer, manager]},
        headers=csrf(audited),
    )

    assert response.status_code == 200
    body = response.json()["data"]
    assert (body["succeeded"], body["failed"]) == (2, 3)
    results = {r["userId"]: r for r in body["results"]}
    assert [r["userId"] for r in body["results"]] == [bob, 999, alice, peer, manager]
    assert results[alice] == {
        "userId": alice,
        "ok": True,
        "outcome": "deactivated",
        "code": None,
        "message": None,
    }
    assert results[bob]["outcome"] == "unchanged"
    assert results[999]["code"] == results[peer]["code"] == "USER_NOT_FOUND"
    assert results[manager]["code"] == "USER_IS_SELF"
    assert response.json()["message"] == "2 succeeded, 3 failed"
    (entry,) = _audit(audited, "users.update")
    assert entry.target_id == str(alice)
    assert _details(entry)["bulk"] is True
    assert _user(audited, manager).is_active  # type: ignore[union-attr]


def test_bulk_activate_revoke_and_delete(audited: TestClient) -> None:
    _admin(audited)
    alice = add_user(audited, "alice", is_active=False)
    bob = add_user(audited, "bob")
    assert login(audited, "bob").status_code == 200
    audited.cookies.clear()
    login(audited, "manager")

    def run(action: str, ids: list[int]) -> list[Any]:
        response = audited.post(
            BULK, json={"action": action, "userIds": ids}, headers=csrf(audited)
        )
        assert response.status_code == 200
        return [r["outcome"] for r in response.json()["data"]["results"]]

    assert run("activate", [alice, bob]) == ["activated", "unchanged"]
    assert run("revokeSessions", [bob]) == ["revoked"]
    assert run("delete", [alice, bob]) == ["deleted", "anonymised"]
    assert len(_audit(audited, "users.delete")) == 2
    assert len(_audit(audited, "users.sessions_revoked")) == 1


def test_bulk_protects_the_last_super_admin(client: TestClient) -> None:
    root = _admin(client, Role.SUPER_ADMIN, "root")
    other = add_user(client, "other", Role.SUPER_ADMIN)

    response = client.post(
        BULK, json={"action": "deactivate", "userIds": [other, root]}, headers=csrf(client)
    )

    results = response.json()["data"]["results"]
    assert results[0]["ok"] is True
    assert results[1]["code"] in {"USER_IS_SELF", "LAST_SUPER_ADMIN"}
    assert _user(client, root).is_active  # type: ignore[union-attr]


@pytest.mark.parametrize(
    "body",
    [
        {"action": "delete", "userIds": []},
        {"action": "delete", "userIds": [1, 1]},
        {"action": "delete", "userIds": list(range(1, 102))},
        {"action": "delete", "userIds": [0]},
        {"action": "promote", "userIds": [1]},
    ],
)
def test_bulk_rejects_invalid_requests(client: TestClient, body: dict[str, Any]) -> None:
    _admin(client)
    response = client.post(BULK, json=body, headers=csrf(client))
    assert response.status_code == 422


def test_bulk_requires_csrf_and_an_admin(client: TestClient) -> None:
    body = {"action": "deactivate", "userIds": [1]}
    assert client.post(BULK, json=body).status_code == 401
    add_user(client, "bob")
    login(client, "bob")
    assert client.post(BULK, json=body, headers=csrf(client)).status_code == 403
    client.cookies.clear()
    _admin(client)
    assert error_code(client.post(BULK, json=body)) == "CSRF_FAILED"


# --- Export -------------------------------------------------------------------------------------


def _csv(response: Any) -> list[list[str]]:
    return list(csv.reader(io.StringIO(response.text.lstrip("\ufeff"))))


def test_csv_export_neutralises_formulas_and_follows_the_list(
    audited: TestClient, clock: FakeClock
) -> None:
    _admin(audited)
    add_user(audited, "amy", display_name="=HYPERLINK(1)", email="amy@example.com")
    add_user(audited, "bob", is_active=False, last_login_at=clock.now - timedelta(days=1))
    add_user(audited, "peer", Role.ADMIN)

    response = audited.get(EXPORT, params={"format": "csv", "sort": "username", "order": "desc"})

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "-users-" in response.headers["content-disposition"]
    rows = _csv(response)
    assert rows[0] == [
        "username",
        "displayName",
        "email",
        "role",
        "status",
        "lastLoginAt",
        "createdAt",
    ]
    assert [row[0] for row in rows[1:]] == ["bob", "amy"]  # ADMIN sees USER accounts only
    assert rows[2][1:5] == ["'=HYPERLINK(1)", "amy@example.com", "USER", "active"]
    assert rows[1][4:6] == ["inactive", "2029-12-31T09:00:00+00:00"]
    assert "argon2" not in response.text
    (entry,) = _audit(audited, "users.export")
    assert _details(entry)["rows"] == 2
    assert _details(entry)["format"] == "csv"


def test_export_applies_filters(client: TestClient) -> None:
    _admin(client, Role.SUPER_ADMIN)
    add_user(client, "amy")
    add_user(client, "bob", is_active=False)

    rows = _csv(client.get(EXPORT, params={"format": "csv", "status": "inactive"}))
    assert [row[0] for row in rows[1:]] == ["bob"]
    rows = _csv(client.get(EXPORT, params={"format": "csv", "role": "SUPER_ADMIN"}))
    assert [row[0] for row in rows[1:]] == ["manager"]


def test_xlsx_export(client: TestClient) -> None:
    _admin(client)
    add_user(client, "amy", display_name="+SUM(A1)")

    response = client.get(EXPORT, params={"format": "xlsx"})

    assert response.status_code == 200
    assert response.headers["content-disposition"].endswith(".xlsx")
    sheet = load_workbook(io.BytesIO(response.content)).active
    assert sheet is not None
    rows = list(sheet.iter_rows(values_only=True))
    assert rows[0][0] == "username"
    assert rows[1][:2] == ("amy", "'+SUM(A1)")


def test_export_is_capped(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(management, "USERS_EXPORT_MAX_ROWS", 1)
    _admin(client)
    add_user(client, "amy")
    add_user(client, "bob")

    response = client.get(EXPORT, params={"format": "csv"})

    assert response.status_code == 400
    assert error_code(response) == "USERS_EXPORT_TOO_LARGE"
    assert client.get(EXPORT, params={"format": "csv", "search": "amy"}).status_code == 200


def test_export_requires_an_admin_and_a_valid_format(client: TestClient) -> None:
    assert client.get(EXPORT, params={"format": "csv"}).status_code == 401
    add_user(client, "bob")
    login(client, "bob")
    assert client.get(EXPORT, params={"format": "csv"}).status_code == 403
    client.cookies.clear()
    _admin(client)
    assert client.get(EXPORT, params={"format": "pdf"}).status_code == 422
