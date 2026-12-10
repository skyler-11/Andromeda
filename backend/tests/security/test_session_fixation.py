"""Session fixation and auth cookie attributes beyond sign-in (covered in test_auth.py).

A browser may already hold cookies an attacker planted, or another account's session. Signing in
must replace every session cookie with fresh server-issued values, and planted values must never
become a session.
"""

from fastapi.testclient import TestClient
from httpx2 import Response

from tests.helpers import (
    ACCESS,
    CSRF,
    REFRESH,
    FakeClock,
    add_user,
    csrf,
    error_code,
    https_client,
    login,
)

ME = "/api/v1/auth/me"
REFRESH_URL = "/api/v1/auth/refresh"
LOGOUT = "/api/v1/auth/logout"
SESSION_COOKIES = (ACCESS, REFRESH, CSRF)


def _set_cookies(response: Response) -> dict[str, str]:
    return {h.split("=", 1)[0]: h for h in response.headers.get_list("set-cookie")}


def _value(header: str) -> str:
    return header.split(";", 1)[0].split("=", 1)[1].strip('"')


def _plant(client: TestClient, values: dict[str, str]) -> None:
    for name, value in values.items():
        client.cookies.set(name, value, domain="testserver", path="/")


def test_planted_cookies_are_replaced_on_sign_in_and_never_become_a_session(
    client: TestClient,
) -> None:
    add_user(client)
    planted = {ACCESS: "attacker-access", REFRESH: "attacker-refresh-token", CSRF: "attacker-csrf"}
    _plant(client, planted)

    signed_in = login(client)

    issued = _set_cookies(signed_in)
    assert set(issued) >= set(SESSION_COOKIES)
    for name in SESSION_COOKIES:
        assert _value(issued[name]) not in ("", planted[name])
    # The attacker's refresh token and CSRF value open nothing, even with each other.
    attacker = https_client(client.app)
    _plant(attacker, planted)
    refused = attacker.post(REFRESH_URL, headers={"X-CSRF-Token": planted[CSRF]})
    assert refused.status_code == 401
    assert error_code(refused) == "NOT_AUTHENTICATED"
    assert attacker.get(ME).status_code == 401


def test_signing_in_over_another_accounts_session_switches_to_a_new_one(
    client: TestClient,
) -> None:
    add_user(client, "mallory")
    add_user(client, "alice")
    attacker = https_client(client.app)
    login(attacker, "mallory")
    mallory = {name: attacker.cookies[name] for name in SESSION_COOKIES}
    client.cookies.update(attacker.cookies)  # e.g. set through a sibling subdomain

    login(client, "alice")

    assert client.get(ME).json()["data"]["username"] == "alice"
    for name in SESSION_COOKIES:
        assert client.cookies[name] != mallory[name]
    # The attacker cannot ride the victim's session with the cookies they planted.
    assert attacker.get(ME).json()["data"]["username"] == "mallory"


def test_each_sign_in_issues_a_new_session_and_rotation_keeps_cookie_flags(
    client: TestClient, clock: FakeClock
) -> None:
    add_user(client)
    first = _set_cookies(login(client))
    second = _set_cookies(login(client))
    for name in SESSION_COOKIES:
        assert _value(first[name]) != _value(second[name])
    # The access token is stateless and stamped to the second, so only a later one differs.
    clock.advance(seconds=5)

    rotated = _set_cookies(client.post(REFRESH_URL, headers=csrf(client)))

    assert set(rotated) == set(SESSION_COOKIES)
    for name in (ACCESS, REFRESH):
        assert _value(rotated[name]) != _value(second[name])
    for name, header in rotated.items():
        attributes = [part.strip().lower() for part in header.split(";")[1:]]
        assert "secure" in attributes
        assert "samesite=strict" in attributes
        assert "path=/" in attributes
        assert ("httponly" in attributes) is (name != CSRF)  # the SPA reads only the CSRF cookie


def test_sign_out_clears_cookies_with_the_path_and_flags_they_were_set_with(
    client: TestClient,
) -> None:
    # Server-side revocation of the refresh token is covered in test_auth.py.
    add_user(client)
    login(client)

    cleared = _set_cookies(client.post(LOGOUT, headers=csrf(client)))

    assert set(cleared) == set(SESSION_COOKIES)
    for header in cleared.values():
        attributes = [part.strip().lower() for part in header.split(";")[1:]]
        # A deletion only works with the path and flags the cookie was set with.
        assert "max-age=0" in attributes
        assert "path=/" in attributes
        assert "secure" in attributes
        assert "samesite=strict" in attributes
