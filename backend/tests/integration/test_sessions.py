"""Users see and end their own sessions; administrators end a user's sessions."""

from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.platform.auth.models import AuthSession, Role
from app.platform.ops.cleanup import clean_up
from tests.helpers import FakeClock, add_user, csrf, error_code, https_client, login

ClientFactory = Callable[..., TestClient]
SESSIONS = "/api/v1/auth/sessions"
EDGE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Edg/131.0"


def _device(client: TestClient, ip: str, user_agent: str = EDGE) -> TestClient:
    device = https_client(client.app, client_ip=ip)
    device.headers["User-Agent"] = user_agent
    return device


def test_users_see_their_devices_and_sign_one_out(client: TestClient) -> None:
    add_user(client, "alice")
    add_user(client, "bob")
    laptop = _device(client, "203.0.113.5")
    phone = _device(client, "198.51.100.7", "Mozilla/5.0 (iPhone) Safari/604.1\x07")
    for device in (laptop, phone):
        login(device)
    bob = _device(client, "192.0.2.1")
    login(bob, "bob")

    listed = laptop.get(SESSIONS).json()["data"]

    assert sorted((s["ipAddress"], s["current"]) for s in listed) == [
        ("198.51.100.7", False),
        ("203.0.113.5", True),
    ]
    phone_session = next(s for s in listed if not s["current"])
    assert phone_session["userAgent"] == "Mozilla/5.0 (iPhone) Safari/604.1"
    assert len(phone_session["id"]) == 20  # a handle, not the internal session ID

    current = next(s for s in listed if s["current"])
    refused = laptop.delete(f"{SESSIONS}/{current['id']}", headers=csrf(laptop))
    assert error_code(refused) == "CURRENT_SESSION"
    bobs = bob.get(SESSIONS).json()["data"][0]["id"]
    assert error_code(laptop.delete(f"{SESSIONS}/{bobs}", headers=csrf(laptop))) == (
        "SESSION_NOT_FOUND"
    )

    ended = laptop.delete(f"{SESSIONS}/{phone_session['id']}", headers=csrf(laptop))

    assert ended.status_code == 200
    assert phone.get("/api/v1/auth/me").status_code == 401
    assert bob.get("/api/v1/auth/me").status_code == 200


def test_sign_out_everywhere_else_keeps_this_session(client: TestClient) -> None:
    add_user(client, "alice")
    devices = [_device(client, f"203.0.113.{n}") for n in range(3)]
    for device in devices:
        login(device)

    response = devices[0].post(f"{SESSIONS}/revoke-others", headers=csrf(devices[0]))

    assert response.json()["data"] == {"count": 2}
    assert response.json()["message"] == "Signed out of 2 other sessions"
    assert [d.get("/api/v1/auth/me").status_code for d in devices] == [200, 401, 401]


def test_administrators_end_a_users_sessions_within_their_scope(client: TestClient) -> None:
    alice_id = add_user(client, "alice")
    root_id = add_user(client, "root", Role.SUPER_ADMIN)
    add_user(client, "admin", Role.ADMIN)
    alice = _device(client, "203.0.113.5")
    login(alice)
    admin = _device(client, "198.51.100.1")
    login(admin, "admin")

    listed = admin.get(f"/api/v1/admin/users/{alice_id}/sessions").json()["data"]
    assert [s["ipAddress"] for s in listed] == ["203.0.113.5"]
    assert listed[0]["current"] is False
    hidden = admin.get(f"/api/v1/admin/users/{root_id}/sessions")
    assert error_code(hidden) == "USER_NOT_FOUND"

    revoked = admin.post(f"/api/v1/admin/users/{alice_id}/sessions/revoke", headers=csrf(admin))

    assert revoked.json()["data"] == {"count": 1}
    assert alice.get("/api/v1/auth/me").status_code == 401
    assert admin.get(f"/api/v1/admin/users/{alice_id}/sessions").json()["data"] == []


def test_cleanup_deletes_finished_sessions_and_their_device_details(
    make_client: ClientFactory, clock: FakeClock
) -> None:
    client = make_client()
    add_user(client, "alice")
    old, current = _device(client, "203.0.113.5"), _device(client, "203.0.113.6")
    login(old)
    old.post("/api/v1/auth/logout", headers=csrf(old))
    clock.advance(days=2)
    login(current)
    app: Any = client.app

    removed = clean_up(app.state.database, 480, clock)

    assert removed["sessions"] == 1
    with app.state.database.session_factory() as session:
        remaining = session.scalars(select(AuthSession.ip_address)).all()
    assert remaining == ["203.0.113.6"]
    assert current.get("/api/v1/auth/me").status_code == 200
    clock.advance(days=8)  # past the 7-day session lifetime plus a day
    assert clean_up(app.state.database, 480, clock)["sessions"] == 1
