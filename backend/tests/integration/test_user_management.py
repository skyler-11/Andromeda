"""Administrative user creation, listing, unlocking and password resets."""

from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from threading import Event

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, func, select
from sqlalchemy.dialects.oracle.base import OracleDialect
from sqlalchemy.orm import ORMExecuteState
from sqlalchemy.sql import Select

from app.platform.auth.management import UserManagementService
from app.platform.auth.models import Role, User
from app.platform.auth.repository import AuthRepository
from app.platform.auth.schemas import UpdateManagedUserRequest
from app.platform.auth.service import AuthRuntime, Principal
from app.platform.database import Base, Database
from app.platform.errors import AppError
from app.platform.settings import PlatformSettings
from tests.helpers import PASSWORD, FakeClock, add_user, csrf, error_code, https_client, login

USERS = "/api/v1/admin/users"
ME = "/api/v1/auth/me"
TEMP_PASSWORD = "temporary-password-1"


@pytest.fixture
def concurrent_database(tmp_path: Path) -> Iterator[Database]:
    database = Database(f"sqlite:///{tmp_path.joinpath('users.db')}")
    Base.metadata.create_all(database.engine)
    yield database
    database.dispose()


def _seed_roles(database: Database, *roles: Role) -> list[int]:
    with database.session_factory.begin() as session:
        users = [
            User(
                username=f"synthetic-{index}",
                display_name=f"Synthetic {index}",
                password_hash="synthetic",
                role=role.value,
            )
            for index, role in enumerate(roles)
        ]
        session.add_all(users)
        session.flush()
        return [user.id for user in users]


def _principal(user_id: int, role: Role) -> Principal:
    soon = datetime.now(UTC) + timedelta(hours=1)
    return Principal(user_id, "synthetic", "Synthetic", None, role, False, "session", soon, soon)


def _admin(client: TestClient, role: Role = Role.ADMIN) -> int:
    user_id = add_user(client, username="manager", role=role)
    assert login(client, username="manager").status_code == 200
    return user_id


def _create_body(
    username: str = " New.User ",
    role: str = "USER",
    password: str = TEMP_PASSWORD,
) -> dict[str, str]:
    return {
        "username": username,
        "displayName": "New User",
        "email": "new@example.test",
        "role": role,
        "temporaryPassword": password,
    }


def test_list_users_is_paginated_and_admin_sees_only_users(client: TestClient) -> None:
    _admin(client)
    add_user(client, username="user-one")
    add_user(client, username="user-two")
    add_user(client, username="other-manager", role=Role.ADMIN)

    first = client.get(USERS, params={"page": 1, "pageSize": 1})
    second = client.get(USERS, params={"page": 2, "pageSize": 1})

    assert first.status_code == second.status_code == 200
    assert first.json()["data"]["total"] == 2
    assert first.json()["data"]["totalPages"] == 2
    assert first.json()["data"]["pageSize"] == 1
    assert first.json()["data"]["items"][0]["id"] != second.json()["data"]["items"][0]["id"]
    assert "passwordHash" not in first.text
    assert client.get(USERS, params={"search": "USER-ONE"}).json()["data"]["total"] == 1


@pytest.mark.parametrize(
    ("params", "expected_code"),
    [
        ({"page": 0}, 422),
        ({"page": 10_001}, 422),
        ({"pageSize": 101}, 422),
        ({"search": "x" * 101}, 422),
        ({"role": "ROOT"}, 422),
        ({"status": "deleted"}, 422),
        ({"sort": "passwordHash"}, 422),
        ({"order": "up"}, 422),
    ],
)
def test_list_query_limits_are_validated(
    client: TestClient, params: dict[str, str | int], expected_code: int
) -> None:
    _admin(client)

    response = client.get(USERS, params=params)

    assert response.status_code == expected_code


def _names(client: TestClient, **params: str) -> list[str]:
    response = client.get(USERS, params={"pageSize": 100, **params})
    assert response.status_code == 200
    return [item["username"] for item in response.json()["data"]["items"]]


def test_list_filters_by_role_and_status(client: TestClient, clock: FakeClock) -> None:
    _admin(client, Role.SUPER_ADMIN)
    add_user(client, "amy")
    add_user(client, "ivan", is_active=False)
    add_user(client, "lena", locked_until=clock.now + timedelta(minutes=5))
    add_user(client, "ada", lock_requires_admin=True)
    add_user(client, "eve", locked_until=clock.now - timedelta(minutes=5))
    # Inactive wins over locked, so this account is only "inactive".
    add_user(client, "otto", is_active=False, lock_requires_admin=True)
    add_user(client, "adam", role=Role.ADMIN)

    assert _names(client, status="locked") == ["ada", "lena"]
    assert _names(client, status="inactive") == ["ivan", "otto"]
    assert _names(client, status="active") == ["adam", "amy", "eve", "manager"]
    assert _names(client, role="ADMIN") == ["adam"]
    assert _names(client, role="USER", status="active", search="E") == ["eve"]


def test_admin_role_filter_outside_scope_is_an_empty_page(client: TestClient) -> None:
    _admin(client)
    add_user(client, "amy")
    add_user(client, "adam", role=Role.ADMIN)
    add_user(client, "root", role=Role.SUPER_ADMIN)

    for role in ("ADMIN", "SUPER_ADMIN"):
        page = client.get(USERS, params={"role": role}).json()["data"]
        assert (page["items"], page["total"], page["totalPages"]) == ([], 0, 0)
    assert _names(client, role="USER") == ["amy"]
    assert _names(client, status="active") == ["amy"]


def test_list_sorts_with_a_stable_tiebreak_and_never_signed_in_last(
    client: TestClient, clock: FakeClock
) -> None:
    _admin(client, Role.SUPER_ADMIN)  # "manager" signs in at clock.now
    earlier = clock.now - timedelta(days=1)
    add_user(client, "carl", display_name="bob", last_login_at=earlier)
    add_user(client, "bea", display_name="Zed", role=Role.ADMIN)
    add_user(client, "abe", display_name="Ann", last_login_at=earlier)
    add_user(client, "dan", display_name="dave")

    assert _names(client) == ["abe", "bea", "carl", "dan", "manager"]
    assert _names(client, order="desc") == ["manager", "dan", "carl", "bea", "abe"]
    assert _names(client, sort="displayName") == ["abe", "carl", "dan", "manager", "bea"]
    # By privilege, then ID: USER accounts in creation order, then ADMIN, then SUPER_ADMIN.
    assert _names(client, sort="role") == ["carl", "abe", "dan", "bea", "manager"]
    assert _names(client, sort="role", order="desc") == ["manager", "bea", "dan", "abe", "carl"]
    # Equal times fall back to the ID; accounts that never signed in stay last both ways.
    assert _names(client, sort="lastLoginAt") == ["carl", "abe", "manager", "bea", "dan"]
    assert _names(client, sort="lastLoginAt", order="desc") == [
        "manager",
        "abe",
        "carl",
        "dan",
        "bea",
    ]
    created = _names(client, sort="createdAt")
    assert created == ["manager", "carl", "bea", "abe", "dan"]
    item = client.get(USERS, params={"search": "carl"}).json()["data"]["items"][0]
    assert item["lastLoginAt"] == "2029-12-31T09:00:00Z"
    assert item["createdAt"]


def test_list_requires_admin(client: TestClient) -> None:
    assert client.get(USERS).status_code == 401
    add_user(client)
    login(client)

    response = client.get(USERS)

    assert response.status_code == 403
    assert error_code(response) == "FORBIDDEN"


def test_super_admin_list_includes_all_roles(client: TestClient) -> None:
    _admin(client, Role.SUPER_ADMIN)
    add_user(client, username="regular")
    add_user(client, username="other-admin", role=Role.ADMIN)

    response = client.get(USERS)

    assert response.status_code == 200
    assert response.json()["data"]["total"] == 3
    assert {item["role"] for item in response.json()["data"]["items"]} == {
        "USER",
        "ADMIN",
        "SUPER_ADMIN",
    }


def test_create_user_forces_password_change_and_does_not_echo_password(
    client: TestClient,
) -> None:
    _admin(client)

    response = client.post(USERS, json=_create_body(), headers=csrf(client))

    assert response.status_code == 201
    assert response.json()["code"] == 201
    assert response.headers["X-Request-ID"]
    user = response.json()["data"]
    assert (user["username"], user["role"], user["mustChangePassword"]) == (
        "new.user",
        "USER",
        True,
    )
    assert "temporary-password-1" not in response.text
    assert "passwordHash" not in response.text

    target = https_client(client.app)
    assert login(target, "new.user", "temporary-password-1").status_code == 200
    assert target.get(ME).json()["data"]["mustChangePassword"] is True


def test_admin_cannot_create_or_promote_privileged_roles(client: TestClient) -> None:
    _admin(client)

    create = client.post(USERS, json=_create_body(role="ADMIN"), headers=csrf(client))
    assert create.status_code == 403
    assert error_code(create) == "FORBIDDEN"

    user_id = add_user(client, username="regular")
    update = client.patch(f"{USERS}/{user_id}", json={"role": "ADMIN"}, headers=csrf(client))
    assert update.status_code == 403


def test_super_admin_can_create_and_manage_admin_accounts(client: TestClient) -> None:
    _admin(client, Role.SUPER_ADMIN)

    created = client.post(USERS, json=_create_body(role="ADMIN"), headers=csrf(client))
    assert created.status_code == 201
    user_id = created.json()["data"]["id"]
    changed = client.patch(
        f"{USERS}/{user_id}",
        json={"displayName": "Operations Admin", "email": None},
        headers=csrf(client),
    )

    assert changed.status_code == 200
    assert changed.json()["data"]["displayName"] == "Operations Admin"
    assert changed.json()["data"]["email"] is None


def test_writes_require_csrf(client: TestClient) -> None:
    _admin(client)

    response = client.post(USERS, json=_create_body())

    assert response.status_code == 403
    assert error_code(response) == "CSRF_FAILED"


def test_duplicate_user_returns_conflict_without_credentials(client: TestClient) -> None:
    _admin(client)
    body = _create_body(password="secret-temporary-password")
    assert client.post(USERS, json=body, headers=csrf(client)).status_code == 201

    response = client.post(USERS, json=body, headers=csrf(client))

    assert response.status_code == 409
    assert error_code(response) == "USERNAME_EXISTS"
    assert "secret-temporary-password" not in response.text


def test_temporary_password_policy_is_enforced(client: TestClient) -> None:
    _admin(client)

    response = client.post(USERS, json=_create_body(password="short"), headers=csrf(client))

    assert response.status_code == 400
    assert error_code(response) == "PASSWORD_POLICY"


def test_invalid_create_input_does_not_echo_temporary_password(client: TestClient) -> None:
    _admin(client)
    body = _create_body(username="   ", password="do-not-echo-this-password")

    response = client.post(USERS, json=body, headers=csrf(client))

    assert response.status_code == 422
    assert "do-not-echo-this-password" not in response.text


def test_deactivation_revokes_existing_sessions(client: TestClient) -> None:
    _admin(client)
    user_id = add_user(client, username="target")
    target = https_client(client.app)
    assert login(target, "target").status_code == 200

    response = client.patch(f"{USERS}/{user_id}", json={"isActive": False}, headers=csrf(client))

    assert response.status_code == 200
    assert target.get(ME).status_code == 401


def test_unlock_resets_lockout_and_user_can_sign_in(client: TestClient) -> None:
    _admin(client)
    user_id = add_user(client, username="locked")
    target = https_client(client.app)
    for _ in range(5):
        login(target, "locked", "wrong password!")
    assert error_code(login(target, "locked")) == "ACCOUNT_LOCKED"

    response = client.post(f"{USERS}/{user_id}/unlock", headers=csrf(client))

    assert response.status_code == 200
    assert response.json()["data"]["lockedUntil"] is None
    assert login(target, "locked", PASSWORD).status_code == 200


def test_password_reset_revokes_sessions_and_requires_change(client: TestClient) -> None:
    _admin(client)
    user_id = add_user(client, username="target")
    target = client.__class__(client.app, base_url="https://testserver")
    assert login(target, "target").status_code == 200
    for _ in range(5):
        login(target, "target", "wrong password!")

    response = client.post(
        f"{USERS}/{user_id}/reset-password",
        json={"temporaryPassword": "replacement-temporary-password"},
        headers=csrf(client),
    )

    assert response.status_code == 200
    assert response.json()["data"]["mustChangePassword"] is True
    assert target.get(ME).status_code == 401
    assert login(target, "target", PASSWORD).status_code == 401
    assert login(target, "target", "replacement-temporary-password").status_code == 200
    assert target.get(ME).json()["data"]["mustChangePassword"] is True


def test_last_active_super_admin_cannot_be_demoted_or_deactivated(client: TestClient) -> None:
    user_id = _admin(client, Role.SUPER_ADMIN)

    demote = client.patch(f"{USERS}/{user_id}", json={"role": "ADMIN"}, headers=csrf(client))
    deactivate = client.patch(f"{USERS}/{user_id}", json={"isActive": False}, headers=csrf(client))

    assert demote.status_code == deactivate.status_code == 409
    assert error_code(demote) == error_code(deactivate) == "LAST_SUPER_ADMIN"


@pytest.mark.parametrize("role", [Role.SUPER_ADMIN, Role.ADMIN])
@pytest.mark.parametrize("change", [{"isActive": False}, {"role": "USER"}])
def test_admins_cannot_deactivate_themselves_or_change_their_own_role(
    client: TestClient, role: Role, change: dict[str, object]
) -> None:
    add_user(client, "root", Role.SUPER_ADMIN)  # so LAST_SUPER_ADMIN does not apply
    user_id = _admin(client, role)

    response = client.patch(f"{USERS}/{user_id}", json=change, headers=csrf(client))

    # Refused before the role scope, so an ADMIN gets USER_IS_SELF rather than a 404.
    assert response.status_code == 409
    assert error_code(response) == "USER_IS_SELF"
    assert client.get(ME).json()["data"]["role"] == role.value


def test_super_admin_can_edit_their_own_profile(client: TestClient) -> None:
    add_user(client, "root", Role.SUPER_ADMIN)
    user_id = _admin(client, Role.SUPER_ADMIN)
    unchanged = {"role": "SUPER_ADMIN", "isActive": True}
    body = {"displayName": "Me", "email": "me@example.com", **unchanged}

    response = client.patch(f"{USERS}/{user_id}", json=body, headers=csrf(client))

    assert response.status_code == 200
    data = response.json()["data"]
    assert (data["displayName"], data["email"], data["role"]) == (
        "Me",
        "me@example.com",
        "SUPER_ADMIN",
    )


def test_admin_profile_edits_of_their_own_account_stay_out_of_scope(client: TestClient) -> None:
    user_id = _admin(client)

    response = client.patch(f"{USERS}/{user_id}", json={"displayName": "Me"}, headers=csrf(client))

    assert response.status_code == 404
    assert error_code(response) == "USER_NOT_FOUND"


def test_super_admin_lock_query_uses_oracle_compatible_boolean_comparison(
    concurrent_database: Database,
) -> None:
    statements: list[str] = []

    def capture(state: ORMExecuteState) -> None:
        statement = state.statement
        assert isinstance(statement, Select)
        statements.append(str(statement.compile(dialect=OracleDialect())))

    with concurrent_database.session_factory() as session:
        event.listen(session, "do_orm_execute", capture)
        AuthRepository(session).active_super_admins_for_update()

    assert "auth_users.is_active = 1" in statements[0]


def test_concurrent_super_admin_demotions_preserve_one_active_account(
    concurrent_database: Database, make_settings: Callable[..., PlatformSettings]
) -> None:
    first_id, second_id = _seed_roles(concurrent_database, Role.SUPER_ADMIN, Role.SUPER_ADMIN)
    # A third superadmin acts, since changing your own role is refused before the race matters.
    actor = _principal(max(first_id, second_id) + 1, Role.SUPER_ADMIN)
    runtime = AuthRuntime.from_settings(make_settings())
    first_checked, second_started, release_first = Event(), Event(), Event()

    class PausedRepository(AuthRepository):
        def active_super_admins_for_update(self) -> int:
            count = super().active_super_admins_for_update()
            first_checked.set()
            if not release_first.wait(5):
                raise TimeoutError("First update was not released")
            return count

    def demote(user_id: int, *, pause: bool) -> str:
        with concurrent_database.session_factory() as session:
            repository = PausedRepository(session) if pause else AuthRepository(session)
            if not pause:
                second_started.set()
            try:
                UserManagementService(repository, runtime).update_user(
                    actor, user_id, UpdateManagedUserRequest(role=Role.USER)
                )
            except AppError as error:
                return error.error_code
            return "updated"

    with ThreadPoolExecutor(max_workers=2) as executor:
        first = executor.submit(demote, first_id, pause=True)
        try:
            assert first_checked.wait(5)
            second = executor.submit(demote, second_id, pause=False)
            assert second_started.wait(5)
            try:
                second.result(timeout=0.5)
            except TimeoutError:
                pass
        finally:
            release_first.set()
        assert first.result(timeout=5) == "updated"
        assert second.result(timeout=5) == "LAST_SUPER_ADMIN"

    with concurrent_database.session_factory() as session:
        count = session.scalar(
            select(func.count())
            .select_from(User)
            .where(User.role == Role.SUPER_ADMIN.value, User.is_active.is_(True))
        )
    assert count == 1


def test_admin_cannot_reset_account_promoted_during_the_request(
    concurrent_database: Database, make_settings: Callable[..., PlatformSettings]
) -> None:
    root_id, admin_id, target_id = _seed_roles(
        concurrent_database, Role.SUPER_ADMIN, Role.ADMIN, Role.USER
    )
    runtime = AuthRuntime.from_settings(make_settings())
    promotion_written, reset_started, target_read, release_promotion = (
        Event(),
        Event(),
        Event(),
        Event(),
    )

    class PromotingRepository(AuthRepository):
        def commit(self) -> None:
            self.session.flush()
            promotion_written.set()
            if not release_promotion.wait(5):
                raise TimeoutError("Promotion was not released")
            super().commit()

    class ResetRepository(AuthRepository):
        def user_by_id_for_update(self, user_id: int) -> User | None:
            user = super().user_by_id_for_update(user_id)
            target_read.set()
            return user

    def promote() -> None:
        with concurrent_database.session_factory() as session:
            UserManagementService(PromotingRepository(session), runtime).update_user(
                _principal(root_id, Role.SUPER_ADMIN),
                target_id,
                UpdateManagedUserRequest(role=Role.ADMIN),
            )

    def reset() -> str:
        with concurrent_database.session_factory() as session:
            reset_started.set()
            try:
                UserManagementService(ResetRepository(session), runtime).reset_password(
                    _principal(admin_id, Role.ADMIN), target_id, TEMP_PASSWORD
                )
            except AppError as error:
                return error.error_code
            return "reset"

    with ThreadPoolExecutor(max_workers=2) as executor:
        first = executor.submit(promote)
        try:
            assert promotion_written.wait(5)
            second = executor.submit(reset)
            assert reset_started.wait(5)
            target_read.wait(0.5)
        finally:
            release_promotion.set()
        first.result(timeout=5)
        assert second.result(timeout=5) == "USER_NOT_FOUND"


@pytest.mark.parametrize("file_backed", [False, True])
def test_super_admin_may_demote_when_another_active_super_admin_exists(
    make_client: Callable[..., TestClient], tmp_path: Path, file_backed: bool
) -> None:
    client = (
        make_client(database_url=f"sqlite:///{tmp_path.joinpath('accounts.db')}")
        if file_backed
        else make_client()
    )
    _admin(client, Role.SUPER_ADMIN)
    user_id = add_user(client, username="second-root", role=Role.SUPER_ADMIN)

    response = client.patch(f"{USERS}/{user_id}", json={"role": "ADMIN"}, headers=csrf(client))

    assert response.status_code == 200
    assert response.json()["data"]["role"] == "ADMIN"


def test_missing_or_out_of_scope_user_is_not_exposed(client: TestClient) -> None:
    _admin(client)
    privileged_id = add_user(client, username="root", role=Role.SUPER_ADMIN)

    missing = client.patch(f"{USERS}/99999", json={"isActive": False}, headers=csrf(client))
    out_of_scope = client.patch(
        f"{USERS}/{privileged_id}", json={"isActive": False}, headers=csrf(client)
    )

    assert missing.status_code == out_of_scope.status_code == 404
    assert error_code(missing) == error_code(out_of_scope) == "USER_NOT_FOUND"
