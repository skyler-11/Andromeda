"""The Requests example feature: who may submit, see, cancel and decide, and what is recorded."""

import io
import threading
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy import select

from app.features.requests.constants import RequestStatus
from app.features.requests.models import Request
from app.modules.audit import AUDIT
from app.modules.email import EMAIL
from app.modules.email.models import OutboxEmail
from app.modules.spreadsheet_import import SPREADSHEET_IMPORT
from app.platform.auth.models import Role, User
from app.platform.demo import seed_demo
from tests.helpers import PASSWORD, FakeClock, add_user, csrf, error_code, https_client, login
from tests.integration.test_email_module import SMTP_ENV

ClientFactory = Callable[..., TestClient]
REQUESTS = "/api/v1/requests"
IMPORTS = "/api/v1/imports/requests"


def _as(client: TestClient, username: str, role: Role = Role.USER, **fields: Any) -> TestClient:
    add_user(client, username, role, **fields)
    person = https_client(client.app)
    assert login(person, username).status_code == 200
    return person


def _submit(person: TestClient, title: str = "New laptop") -> dict[str, Any]:
    body = {"title": f"  {title}  ", "details": "Mine is five years old", "category": "equipment"}
    response = person.post(REQUESTS, json=body, headers=csrf(person))
    assert response.status_code == 201
    created: dict[str, Any] = response.json()["data"]
    return created


def test_users_submit_see_and_cancel_only_their_own_requests(client: TestClient) -> None:
    alice, bob = _as(client, "alice"), _as(client, "bob")

    mine = _submit(alice)
    _submit(bob, "Training course")

    assert (mine["title"], mine["status"], mine["canCancel"], mine["canDecide"]) == (
        "New laptop",
        "pending",
        True,
        False,
    )
    listed = alice.get(REQUESTS).json()["data"]
    assert [item["title"] for item in listed["items"]] == ["New laptop"]
    assert error_code(bob.get(f"{REQUESTS}/{mine['id']}")) == "REQUEST_NOT_FOUND"
    assert alice.get(REQUESTS, params={"scope": "all"}).status_code == 403
    assert error_code(bob.post(f"{REQUESTS}/{mine['id']}/cancel", headers=csrf(bob))) == (
        "REQUEST_NOT_FOUND"
    )

    cancelled = alice.post(f"{REQUESTS}/{mine['id']}/cancel", headers=csrf(alice))

    assert cancelled.json()["data"]["status"] == "cancelled"
    again = alice.post(f"{REQUESTS}/{mine['id']}/cancel", headers=csrf(alice))
    assert error_code(again) == "REQUEST_NOT_PENDING"


def test_administrators_review_others_but_never_their_own(client: TestClient) -> None:
    alice, admin = _as(client, "alice"), _as(client, "admin", Role.ADMIN)
    theirs, own = _submit(alice), _submit(admin, "Second monitor")

    queue = admin.get(REQUESTS, params={"scope": "all", "status": "pending"}).json()["data"]
    assert {item["title"] for item in queue["items"]} == {"New laptop", "Second monitor"}
    by_title = {item["title"]: item for item in queue["items"]}
    assert by_title["New laptop"]["canDecide"] is True
    assert by_title["Second monitor"]["canDecide"] is False
    assert (
        alice.post(f"{REQUESTS}/{theirs['id']}/approve", json={}, headers=csrf(alice)).status_code
        == 403
    )
    self_approval = admin.post(f"{REQUESTS}/{own['id']}/approve", json={}, headers=csrf(admin))
    assert error_code(self_approval) == "REQUEST_OWN_DECISION"
    no_reason = admin.post(
        f"{REQUESTS}/{theirs['id']}/reject", json={"note": " "}, headers=csrf(admin)
    )
    assert error_code(no_reason) == "REQUEST_NOTE_REQUIRED"

    rejected = admin.post(
        f"{REQUESTS}/{theirs['id']}/reject", json={"note": "Budget is spent"}, headers=csrf(admin)
    ).json()["data"]

    assert (rejected["status"], rejected["decidedBy"], rejected["decisionNote"]) == (
        "rejected",
        "Admin",
        "Budget is spent",
    )
    seen_by_alice = alice.get(f"{REQUESTS}/{theirs['id']}").json()["data"]
    assert (seen_by_alice["status"], seen_by_alice["canCancel"]) == ("rejected", False)


def test_two_reviewers_deciding_at_once_produce_one_decision(make_client: ClientFactory) -> None:
    client = make_client()
    alice = _as(client, "alice")
    reviewers = [_as(client, f"admin{n}", Role.ADMIN) for n in range(2)]
    request_id = _submit(alice)["id"]
    results: list[int] = []

    def decide(reviewer: TestClient, verb: str) -> None:
        body = {"note": "Decided"}
        url = f"{REQUESTS}/{request_id}/{verb}"
        results.append(reviewer.post(url, json=body, headers=csrf(reviewer)).status_code)

    threads = [
        threading.Thread(target=decide, args=(reviewers[0], "approve")),
        threading.Thread(target=decide, args=(reviewers[1], "reject")),
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert sorted(results) == [200, 409]


def test_decisions_are_audited_and_emailed(
    make_client: ClientFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    for key, value in SMTP_ENV.items():
        monkeypatch.setenv(key, value)
    client = make_client(
        catalog=(AUDIT, EMAIL),
        modules=["audit", "email"],
        public_url="https://app.example.test",
    )
    alice = _as(client, "alice", email="alice@example.test")
    root = _as(client, "root", Role.SUPER_ADMIN)
    request_id = _submit(alice)["id"]

    root.post(f"{REQUESTS}/{request_id}/approve", json={"note": "Enjoy"}, headers=csrf(root))

    events = root.get("/api/v1/audit/events", params={"targetType": "request"}).json()["data"]
    assert [e["action"] for e in events["items"]] == ["requests.approve", "requests.create"]
    app: Any = client.app
    with app.state.database.session_factory() as session:
        queued = session.scalars(select(OutboxEmail)).one()
    assert queued.recipients == "alice@example.test"
    assert queued.subject == "Andromeda: your request was approved"
    assert f"https://app.example.test/requests/{request_id}" in queued.body_text


def test_dashboard_shows_the_review_queue_to_reviewers_only(client: TestClient) -> None:
    alice, admin = _as(client, "alice"), _as(client, "admin", Role.ADMIN)
    _submit(alice)
    _submit(admin, "Second monitor")

    def keys(person: TestClient) -> dict[str, int]:
        cards = person.get("/api/v1/dashboard").json()["data"]["cards"]
        return {c["key"]: c["value"] for c in cards if c["key"].startswith("requests_")}

    assert keys(alice) == {"requests_mine_open": 1}
    # The admin's own request is not theirs to review.
    assert keys(admin) == {"requests_pending_review": 1, "requests_mine_open": 1}


def test_deleting_a_requester_anonymises_the_account(client: TestClient) -> None:
    alice, admin = _as(client, "alice"), _as(client, "admin", Role.ADMIN)
    mine = _submit(alice)

    deleted = admin.delete(f"/api/v1/admin/users/{mine['requester']['id']}", headers=csrf(admin))

    assert deleted.json()["data"] == {"outcome": "anonymised"}
    kept = admin.get(f"{REQUESTS}/{mine['id']}").json()["data"]
    assert kept["title"] == "New laptop"


def test_input_is_validated(client: TestClient) -> None:
    alice = _as(client, "alice")

    for body in ({"title": "   "}, {"title": "x" * 201}, {"title": "Ok", "category": "holiday"}):
        assert alice.post(REQUESTS, json=body, headers=csrf(alice)).status_code == 422
    assert alice.get(REQUESTS, params={"scope": "everyone"}).status_code == 422


def _seed_demo(client: TestClient, clock: FakeClock) -> str:
    app: Any = client.app
    seeds = [seed for seed in app.state.demo_seeds if seed.name == "requests"]
    with app.state.database.session_factory() as session:
        report = seed_demo(session, PASSWORD, seeds, clock())
        session.commit()
    [(_, summary)] = report.seeded
    return summary


def test_demo_seeder_adds_requests_in_every_status_within_the_rules(
    client: TestClient, clock: FakeClock
) -> None:
    assert _seed_demo(client, clock).startswith("added 9 ")
    assert _seed_demo(client, clock).startswith("added 0 ")

    app: Any = client.app
    with app.state.database.session_factory() as session:
        rows = session.scalars(select(Request)).all()
        roles = {user.id: user.role for user in session.scalars(select(User))}
        inactive = {user.id for user in session.scalars(select(User)) if not user.is_active}
    assert len(rows) == 9
    assert {row.status for row in rows} == {status.value for status in RequestStatus}
    for row in rows:
        assert row.requester_id not in inactive
        assert row.created_at <= row.updated_at <= clock()
        decided = row.status in ("approved", "rejected")
        assert (row.decided_by_id is not None) is decided
        if decided:
            assert row.decided_by_id != row.requester_id
            assert roles[row.decided_by_id] in ("ADMIN", "SUPER_ADMIN")
            assert row.decided_at is not None and row.created_at < row.decided_at
        if row.status == "rejected":
            assert row.decision_note
    # The API agrees: a reviewer sees them all and may decide on others' pending requests only.
    admin = https_client(client.app)
    assert login(admin, "demo.admin").status_code == 200
    listed = admin.get(REQUESTS, params={"scope": "all", "pageSize": 50}).json()["data"]
    assert listed["total"] == 9
    pending = [item for item in listed["items"] if item["status"] == "pending"]
    own = [item for item in pending if item["requester"]["username"] == "demo.admin"]
    assert len(own) == 1 and own[0]["canDecide"] is False
    assert all(item["canDecide"] for item in pending if item not in own)


def test_requests_can_be_imported_from_excel_as_pending_requests(
    make_client: ClientFactory,
) -> None:
    client = make_client(catalog=(SPREADSHEET_IMPORT,), modules=["spreadsheet_import"])
    alice = _as(client, "alice")
    workbook = Workbook()
    sheet = workbook.active
    assert sheet is not None
    for row in (
        ("Title", "Details", "Category"),
        ("Second monitor", "For spreadsheets", " Equipment "),
        ("Badge access", None, None),
        ("Course", None, "holiday"),
    ):
        sheet.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    files = {"file": ("requests.xlsx", buffer.getvalue(), "application/octet-stream")}

    preview = alice.post(f"{IMPORTS}/preview", files=files, headers=csrf(alice)).json()["data"]
    assert [row["problems"] != [] for row in preview["rows"]] == [False, False, True]
    assert preview["rows"][2]["problems"][0]["column"] == "category"
    form = {"sha256": preview["sha256"], "skipInvalid": "true"}
    result = alice.post(f"{IMPORTS}/commit", files=files, data=form, headers=csrf(alice))

    assert result.json()["data"] == {"saved": 2, "skipped": 1}
    listed = alice.get(REQUESTS).json()["data"]["items"]
    assert {(item["title"], item["category"], item["status"]) for item in listed} == {
        ("Second monitor", "equipment", "pending"),
        ("Badge access", "other", "pending"),
    }
