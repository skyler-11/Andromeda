"""Progressive lockout per username and client network, ending in an administrator unlock."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import manage
from app.platform.auth.models import Role, User
from app.platform.auth.repository import AuthRepository
from tests.helpers import PASSWORD, FakeClock, add_user, csrf, error_code, https_client, login

ClientFactory = Callable[..., TestClient]
OFFICE, HOME = "203.0.113.10", "198.51.100.20"


def _fail(client: TestClient, times: int, username: str = "alice") -> list[int]:
    return [login(client, username, "wrong-password").status_code for _ in range(times)]


def _from(client: TestClient, ip: str) -> TestClient:
    # Shares the running app; the fixture's client already started its lifespan.
    return https_client(client.app, client_ip=ip)


def _user(client: TestClient, username: str) -> User:
    app: Any = client.app
    with app.state.database.session_factory() as session:
        user: User = session.scalars(select(User).where(User.username == username)).one()
        session.expunge(user)
        return user


def test_lock_doubles_each_cycle_and_lifts_after_it_ends(
    make_client: ClientFactory, clock: FakeClock
) -> None:
    client = _from(make_client(), OFFICE)
    add_user(client, "alice")

    assert _fail(client, 5) == [401, 401, 401, 401, 401]
    locked = login(client)
    assert locked.status_code == 423
    assert error_code(locked) == "ACCOUNT_LOCKED"
    assert 1 <= int(locked.headers["Retry-After"]) <= 61

    clock.advance(minutes=1, seconds=1)
    assert _fail(client, 5) == [401] * 5  # second cycle
    clock.advance(minutes=1, seconds=1)
    assert login(client).status_code == 423  # now 2 minutes
    clock.advance(minutes=1)
    assert login(client).status_code == 200


def test_a_lock_from_one_network_does_not_lock_the_user_out_elsewhere(
    make_client: ClientFactory,
) -> None:
    app_client = make_client()
    attacker, user = _from(app_client, HOME), _from(app_client, OFFICE)
    add_user(app_client, "alice")

    _fail(attacker, 5)

    assert login(attacker).status_code == 423
    assert login(user).status_code == 200


def test_unknown_names_are_locked_exactly_like_real_ones(make_client: ClientFactory) -> None:
    client = _from(make_client(), OFFICE)

    assert _fail(client, 5, "nobody") == [401] * 5
    assert error_code(login(client, "nobody")) == "ACCOUNT_LOCKED"


def test_the_admin_lock_looks_the_same_for_real_and_unknown_names(
    make_client: ClientFactory, clock: FakeClock
) -> None:
    client = _from(
        make_client(auth={"lockout_threshold": 2, "lockout_admin_after_cycles": 2}), OFFICE
    )
    add_user(client, "alice")
    for name in ("alice", "nobody"):
        for _ in range(2):
            _fail(client, 2, name)
            clock.advance(hours=1)

    real, unknown = login(client, "alice"), login(client, "nobody")

    assert real.status_code == unknown.status_code == 423
    assert "Retry-After" not in real.headers
    assert "Retry-After" not in unknown.headers
    assert real.json()["message"] == unknown.json()["message"]
    assert login(_from(client, HOME), "nobody").status_code == 423


def test_success_resets_the_failure_count(make_client: ClientFactory) -> None:
    client = _from(make_client(), OFFICE)
    add_user(client, "alice")

    _fail(client, 4)
    assert login(client).status_code == 200
    assert _fail(client, 4) == [401] * 4
    assert login(client).status_code == 200


def test_repeated_cycles_require_an_administrator_to_unlock(
    make_client: ClientFactory, clock: FakeClock
) -> None:
    client = _from(
        make_client(auth={"lockout_threshold": 2, "lockout_admin_after_cycles": 3}), OFFICE
    )
    alice_id = add_user(client, "alice")
    add_user(client, "root", Role.ADMIN)

    for _ in range(3):
        _fail(client, 2)
        clock.advance(hours=1)

    assert _user(client, "alice").lock_requires_admin
    assert login(client).status_code == 423
    elsewhere = _from(client, HOME)
    assert login(elsewhere).status_code == 423  # the account itself is now locked
    clock.advance(days=2)
    assert login(client).status_code == 423

    login(elsewhere, "root")
    listed = elsewhere.get("/api/v1/admin/users", params={"search": "alice"}).json()
    assert listed["data"]["items"][0]["requiresUnlock"] is True
    unlocked = elsewhere.post(f"/api/v1/admin/users/{alice_id}/unlock", headers=csrf(elsewhere))
    assert unlocked.json()["data"]["requiresUnlock"] is False

    assert login(client, "alice", PASSWORD).status_code == 200


def test_lockout_can_be_turned_off(make_client: ClientFactory) -> None:
    client = _from(make_client(auth={"lockout_threshold": 0}), OFFICE)
    add_user(client, "alice")

    assert _fail(client, 8) == [401] * 8
    assert login(client).status_code == 200


def test_a_lock_cycle_starts_only_once_even_for_simultaneous_failures(
    make_client: ClientFactory, clock: FakeClock
) -> None:
    client = make_client()
    app: Any = client.app
    with app.state.database.session_factory() as session:
        repo = AuthRepository(session)
        throttle = repo.throttle_for_update("alice", "203.0.113.0/24", clock.now)
        for _ in range(5):
            repo.count_failure(throttle.id, clock.now)
        first = repo.start_lock_cycle(throttle.id, 5)
        second = repo.start_lock_cycle(throttle.id, 5)

    assert (first, second) == (1, None)


def test_the_command_line_unlock_recovers_a_locked_out_administrator(
    make_client: ClientFactory, clock: FakeClock, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = _from(
        make_client(auth={"lockout_threshold": 1, "lockout_admin_after_cycles": 1}), OFFICE
    )
    add_user(client, "root", Role.SUPER_ADMIN)
    _fail(client, 1, "root")
    assert login(client, "root").status_code == 423

    app: Any = client.app
    monkeypatch.setenv("APP_DATABASE_URL", app.state.settings.database_url)
    assert manage.main(["unlock", "--username", "ROOT"]) == 0

    assert login(client, "root").status_code == 200
