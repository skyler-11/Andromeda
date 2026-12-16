"""Login, sessions, refresh rotation, logout, lockout and password change."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import update

from app.platform.auth.models import Role, User
from tests.helpers import (
    ACCESS,
    CSRF,
    PASSWORD,
    REFRESH,
    FakeClock,
    add_user,
    csrf,
    error_code,
    https_client,
    login,
    replace_cookie,
)

ME = "/api/v1/auth/me"
REFRESH_URL = "/api/v1/auth/refresh"
LOGOUT = "/api/v1/auth/logout"
CHANGE_PASSWORD = "/api/v1/auth/password"


def _set_cookie_headers(response: Response) -> list[str]:
    return response.headers.get_list("set-cookie")


def test_login_sets_hardened_cookies_and_returns_user(client: TestClient) -> None:
    add_user(client, role=Role.ADMIN)

    response = login(client)

    assert response.status_code == 200
    assert response.json()["data"] == {
        "id": 1,
        "username": "alice",
        "displayName": "Alice",
        "email": None,
        "role": "ADMIN",
        "mustChangePassword": False,
        "preferences": {
            "theme": "dark",
            "accent": None,
            "customAccent": None,
            "layout": "sidebar",
            "density": "comfortable",
        },
        # Idle 10 minutes and absolute 168 hours from the fake clock's sign-in at 09:00.
        "session": {"idleExpiresAt": "2030-01-01T09:10:00Z", "expiresAt": "2030-01-08T09:00:00Z"},
    }
    cookies = {header.split("=", 1)[0]: header for header in _set_cookie_headers(response)}
    for name in (ACCESS, REFRESH):
        assert "HttpOnly" in cookies[name]
    assert "HttpOnly" not in cookies[CSRF]
    for header in cookies.values():
        assert "Secure" in header
        assert "SameSite=strict" in header
        assert "Path=/" in header
    assert client.get(ME).json()["data"]["username"] == "alice"


def test_username_is_case_insensitive(client: TestClient) -> None:
    add_user(client)

    assert login(client, username="  ALICE ").status_code == 200


@pytest.mark.parametrize("case", ["wrong_password", "unknown_user", "inactive_user"])
def test_failed_login_is_indistinguishable(client: TestClient, case: str) -> None:
    add_user(client, is_active=case != "inactive_user")
    username = "nobody" if case == "unknown_user" else "alice"
    password = "wrong password!" if case == "wrong_password" else PASSWORD

    response = login(client, username=username, password=password)

    assert response.status_code == 401
    assert error_code(response) == "INVALID_CREDENTIALS"
    assert response.json()["message"] == "The username or password is incorrect"
    assert not _set_cookie_headers(response)


def test_login_validation_does_not_echo_password(client: TestClient) -> None:
    response = client.post("/api/v1/auth/login", json={"username": "", "password": "s3cret!"})

    assert response.status_code == 422
    assert "s3cret!" not in response.text


def test_account_locks_after_threshold_and_unlocks_after_timeout(
    client: TestClient, clock: FakeClock
) -> None:
    add_user(client)
    for _ in range(5):
        assert error_code(login(client, password="wrong password!")) == "INVALID_CREDENTIALS"

    locked = login(client)
    assert locked.status_code == 423
    assert error_code(locked) == "ACCOUNT_LOCKED"

    clock.advance(minutes=15, seconds=1)
    assert login(client).status_code == 200


def test_successful_login_resets_failure_count(client: TestClient) -> None:
    add_user(client)
    for _ in range(4):
        login(client, password="wrong password!")
    assert login(client).status_code == 200

    for _ in range(4):
        login(client, password="wrong password!")
    assert login(client).status_code == 200


def test_lockout_can_be_disabled(make_client: Callable[..., TestClient]) -> None:
    client = make_client(auth={"lockout_threshold": 0})
    add_user(client)
    for _ in range(10):
        login(client, password="wrong password!")

    assert login(client).status_code == 200


@pytest.mark.parametrize("token", [None, "not-a-jwt", "e30.e30.e30"])
def test_me_rejects_missing_or_invalid_token(client: TestClient, token: str | None) -> None:
    if token:
        replace_cookie(client, ACCESS, token)

    response = client.get(ME)

    assert response.status_code == 401
    assert error_code(response) == "NOT_AUTHENTICATED"
    assert response.json()["requestId"] == response.headers["X-Request-ID"]


def test_token_signed_with_another_key_is_rejected(
    client: TestClient, make_client: Callable[..., TestClient]
) -> None:
    other = make_client(auth={"secret_key": "another-secret-key-that-is-long-enough-987"})
    add_user(other)
    login(other)
    replace_cookie(client, ACCESS, other.cookies[ACCESS])
    add_user(client)

    assert error_code(client.get(ME)) == "NOT_AUTHENTICATED"


def test_expired_access_token_is_refreshed(
    make_client: Callable[..., TestClient], clock: FakeClock
) -> None:
    # An idle limit longer than the access token's life, so the session outlives the token.
    client = make_client(auth={"session_idle_minutes": 30})
    add_user(client)
    login(client)
    old_refresh = client.cookies[REFRESH]
    clock.advance(minutes=16)

    expired = client.get(ME)
    assert expired.status_code == 401
    assert error_code(expired) == "ACCESS_TOKEN_EXPIRED"

    refreshed = client.post(REFRESH_URL, headers=csrf(client))
    assert refreshed.status_code == 200
    assert client.cookies[REFRESH] != old_refresh
    assert client.get(ME).status_code == 200


@pytest.mark.parametrize("header", [None, "forged"])
def test_refresh_requires_session_csrf_token(client: TestClient, header: str | None) -> None:
    add_user(client)
    login(client)
    headers = {"X-CSRF-Token": header} if header else {}

    response = client.post(REFRESH_URL, headers=headers)

    assert response.status_code == 403
    assert error_code(response) == "CSRF_FAILED"


def test_refresh_without_cookie_is_unauthenticated(client: TestClient) -> None:
    response = client.post(REFRESH_URL)

    assert response.status_code == 401
    assert error_code(response) == "NOT_AUTHENTICATED"


def test_concurrent_refresh_within_grace_is_tolerated(client: TestClient) -> None:
    add_user(client)
    login(client)
    headers, old_refresh = csrf(client), client.cookies[REFRESH]
    client.post(REFRESH_URL, headers=headers)

    replace_cookie(client, REFRESH, old_refresh)
    late = client.post(REFRESH_URL, headers=headers)

    assert late.status_code == 200
    assert late.json()["message"] == "Session was already refreshed"
    assert not _set_cookie_headers(late)


def test_reused_refresh_token_after_grace_revokes_session(
    client: TestClient, clock: FakeClock
) -> None:
    add_user(client)
    login(client)
    headers, stolen = csrf(client), client.cookies[REFRESH]
    client.post(REFRESH_URL, headers=headers)
    current = client.cookies[REFRESH]
    clock.advance(seconds=31)

    replace_cookie(client, REFRESH, stolen)
    assert error_code(client.post(REFRESH_URL, headers=headers)) == "NOT_AUTHENTICATED"

    replace_cookie(client, REFRESH, current)
    assert client.post(REFRESH_URL, headers=headers).status_code == 401
    assert client.get(ME).status_code == 401


def test_idle_session_expires(client: TestClient, clock: FakeClock) -> None:
    add_user(client)
    login(client)
    clock.advance(minutes=11)

    # The access token is still within its 15 minutes, but the session has been idle too long.
    me = client.get(ME)
    assert me.status_code == 401
    assert error_code(me) == "SESSION_EXPIRED"
    response = client.post(REFRESH_URL, headers=csrf(client))

    assert response.status_code == 401
    assert error_code(response) == "SESSION_EXPIRED"


def test_absolute_session_lifetime_is_enforced(
    make_client: Callable[..., TestClient], clock: FakeClock
) -> None:
    client = make_client(auth={"session_absolute_hours": 2, "session_idle_minutes": 60})
    add_user(client)
    login(client)
    for _ in range(2):
        clock.advance(minutes=50)
        assert client.post(REFRESH_URL, headers=csrf(client)).status_code == 200
    clock.advance(minutes=25)

    assert error_code(client.post(REFRESH_URL, headers=csrf(client))) == "SESSION_EXPIRED"


def test_session_times_follow_refreshes_but_not_ordinary_requests(
    client: TestClient, clock: FakeClock
) -> None:
    add_user(client)
    login(client)
    clock.advance(minutes=5)
    assert client.get(ME).json()["data"]["session"] == {
        "idleExpiresAt": "2030-01-01T09:10:00Z",
        "expiresAt": "2030-01-08T09:00:00Z",
    }
    clock.advance(minutes=3)

    refreshed = client.post(REFRESH_URL, headers=csrf(client)).json()["data"]["session"]

    assert refreshed == {
        "idleExpiresAt": "2030-01-01T09:18:00Z",
        "expiresAt": "2030-01-08T09:00:00Z",
    }
    assert client.get(ME).json()["data"]["session"] == refreshed


def test_logout_revokes_session_and_clears_cookies(client: TestClient) -> None:
    add_user(client)
    login(client)
    access, refresh, headers = client.cookies[ACCESS], client.cookies[REFRESH], csrf(client)

    response = client.post(LOGOUT, headers=headers)

    assert response.status_code == 200
    assert all("Max-Age=0" in header for header in _set_cookie_headers(response))
    replace_cookie(client, ACCESS, access)
    replace_cookie(client, REFRESH, refresh)
    assert client.get(ME).status_code == 401
    assert client.post(REFRESH_URL, headers=headers).status_code == 401


def test_logout_without_session_succeeds(client: TestClient) -> None:
    assert client.post(LOGOUT).status_code == 200


def test_logout_with_session_requires_csrf(client: TestClient) -> None:
    add_user(client)
    login(client)

    response = client.post(LOGOUT)

    assert response.status_code == 403
    assert client.get(ME).status_code == 200


def test_deactivated_user_loses_access_immediately(client: TestClient) -> None:
    user_id = add_user(client)
    login(client)
    app: object = client.app
    with app.state.database.engine.begin() as connection:  # type: ignore[attr-defined]
        connection.execute(update(User).where(User.id == user_id).values(is_active=False))

    assert error_code(client.get(ME)) == "NOT_AUTHENTICATED"


def test_change_password_requires_csrf(client: TestClient) -> None:
    add_user(client)
    login(client)

    response = client.post(
        CHANGE_PASSWORD, json={"currentPassword": PASSWORD, "newPassword": "a new long password"}
    )

    assert error_code(response) == "CSRF_FAILED"


@pytest.mark.parametrize(
    ("current", "new", "code"),
    [
        ("wrong password!", "a new long password", "WRONG_CURRENT_PASSWORD"),
        (PASSWORD, "short", "PASSWORD_POLICY"),
        (PASSWORD, PASSWORD, "PASSWORD_POLICY"),
    ],
)
def test_change_password_rejections(client: TestClient, current: str, new: str, code: str) -> None:
    add_user(client)
    login(client)

    response = client.post(
        CHANGE_PASSWORD,
        json={"currentPassword": current, "newPassword": new},
        headers=csrf(client),
    )

    assert response.status_code == 400
    assert error_code(response) == code


def test_change_password_clears_flag_and_revokes_other_sessions(client: TestClient) -> None:
    add_user(client, must_change_password=True)
    other_device = https_client(client.app)
    login(other_device)
    login(client)
    assert client.get(ME).json()["data"]["mustChangePassword"] is True

    response = client.post(
        CHANGE_PASSWORD,
        json={"currentPassword": PASSWORD, "newPassword": "a new long password"},
        headers=csrf(client),
    )

    assert response.status_code == 200
    assert response.json()["data"]["mustChangePassword"] is False
    assert client.get(ME).status_code == 200
    assert other_device.get(ME).status_code == 401
    assert login(client, password="a new long password").status_code == 200
