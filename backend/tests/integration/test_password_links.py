"""One-time set-password links emailed to users instead of typed temporary passwords."""

import re
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.modules.email import EMAIL
from app.modules.email.models import OutboxEmail
from app.platform.auth.models import PasswordLink, Role
from tests.helpers import PASSWORD, FakeClock, add_user, csrf, error_code, login

ClientFactory = Callable[..., TestClient]
USERS = "/api/v1/admin/users"
INSPECT = "/api/v1/auth/password-link/inspect"
COMPLETE = "/api/v1/auth/password-link/complete"
NEW_PASSWORD = "chosen-by-the-user-123"
TOKEN = re.compile(r"/set-password#token=([A-Za-z0-9_-]+)")


@pytest.fixture
def email_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("EMAIL_SMTP_HOST", "smtp.example.test")
    monkeypatch.setenv("EMAIL_FROM_ADDRESS", "app@example.test")
    monkeypatch.setenv("EMAIL_POLL_SECONDS", "3600")


@pytest.fixture
def admin(email_env: None, make_client: ClientFactory) -> TestClient:
    client = make_client(catalog=(EMAIL,), modules=["email"], public_url="https://app.example.test")
    add_user(client, "root", Role.ADMIN)
    login(client, "root")
    return client


def _emails(client: TestClient) -> list[OutboxEmail]:
    app: Any = client.app
    with app.state.database.session_factory() as session:
        return list(session.scalars(select(OutboxEmail).order_by(OutboxEmail.id)).all())


def _token_from_last_email(client: TestClient) -> str:
    email = _emails(client)[-1]
    match = TOKEN.search(email.body_text)
    assert match is not None
    assert "https://app.example.test/set-password#token=" in email.body_text
    return match.group(1)


def _create_with_link(client: TestClient, email: str | None = "bob@example.test") -> Any:
    body = {"username": "bob", "displayName": "Bob", "email": email, "sendSetupLink": True}
    return client.post(USERS, json=body, headers=csrf(client))


def test_meta_reports_whether_links_can_be_sent(
    admin: TestClient, make_client: ClientFactory
) -> None:
    assert admin.get("/api/v1/meta").json()["data"]["passwordLinks"] is True
    assert make_client().get("/api/v1/meta").json()["data"]["passwordLinks"] is False


def test_new_user_sets_their_own_password_through_the_emailed_link(admin: TestClient) -> None:
    created = _create_with_link(admin)
    assert created.status_code == 201
    assert "emailed" in created.json()["message"]
    token = _token_from_last_email(admin)
    assert _emails(admin)[-1].recipients == "bob@example.test"

    app: Any = admin.app
    with app.state.database.session_factory() as session:
        stored = session.scalars(select(PasswordLink.token_hash)).one()
    assert token not in stored  # only a hash is kept

    info = admin.post(INSPECT, json={"token": token})
    assert info.json()["data"] == {"username": "bob", "displayName": "Bob"}
    too_short = admin.post(COMPLETE, json={"token": token, "newPassword": "short"})
    assert error_code(too_short) == "PASSWORD_POLICY"

    assert (
        admin.post(COMPLETE, json={"token": token, "newPassword": NEW_PASSWORD}).status_code == 200
    )
    signed_in = login(admin, "bob", NEW_PASSWORD)
    assert signed_in.status_code == 200
    assert signed_in.json()["data"]["mustChangePassword"] is False

    reused = admin.post(COMPLETE, json={"token": token, "newPassword": "another-password-123"})
    assert error_code(reused) == "PASSWORD_LINK_INVALID"


def test_links_expire_and_unknown_tokens_reveal_nothing(
    admin: TestClient, clock: FakeClock
) -> None:
    _create_with_link(admin)
    token = _token_from_last_email(admin)
    clock.advance(hours=25)

    expired = admin.post(INSPECT, json={"token": token})
    unknown = admin.post(INSPECT, json={"token": "x" * 43})
    assert expired.status_code == unknown.status_code == 400
    assert expired.json()["message"] == unknown.json()["message"]


def test_a_reset_link_keeps_the_old_password_until_it_is_used(admin: TestClient) -> None:
    user_id = add_user(admin, "carol", email="carol@example.test")
    reset = admin.post(
        f"{USERS}/{user_id}/reset-password", json={"sendLink": True}, headers=csrf(admin)
    )
    assert reset.status_code == 200
    first = _token_from_last_email(admin)

    admin.post(f"{USERS}/{user_id}/reset-password", json={"sendLink": True}, headers=csrf(admin))
    second = _token_from_last_email(admin)
    assert error_code(admin.post(INSPECT, json={"token": first})) == "PASSWORD_LINK_INVALID"

    carol = TestClient(admin.app, base_url="https://testserver")
    assert login(carol, "carol", PASSWORD).status_code == 200
    admin.post(COMPLETE, json={"token": second, "newPassword": NEW_PASSWORD})

    assert carol.get("/api/v1/auth/me").status_code == 401  # sessions were revoked
    assert login(carol, "carol", PASSWORD).status_code == 401
    assert login(carol, "carol", NEW_PASSWORD).status_code == 200


@pytest.mark.parametrize(
    "cancel",
    ["temporary_password", "email_change", "deactivation", "own_password_change"],
)
def test_outstanding_links_are_cancelled_when_the_account_changes(
    admin: TestClient, cancel: str
) -> None:
    user_id = add_user(admin, "carol", email="carol@example.test")
    admin.post(f"{USERS}/{user_id}/reset-password", json={"sendLink": True}, headers=csrf(admin))
    token = _token_from_last_email(admin)

    if cancel == "temporary_password":
        body = {"temporaryPassword": "temporary-password-1"}
        admin.post(f"{USERS}/{user_id}/reset-password", json=body, headers=csrf(admin))
    elif cancel == "email_change":
        body = {"email": "new@example.test"}
        admin.patch(f"{USERS}/{user_id}", json=body, headers=csrf(admin))
    elif cancel == "deactivation":
        admin.patch(f"{USERS}/{user_id}", json={"isActive": False}, headers=csrf(admin))
    else:
        carol = TestClient(admin.app, base_url="https://testserver")
        login(carol, "carol")
        change = {"currentPassword": PASSWORD, "newPassword": NEW_PASSWORD}
        assert (
            carol.post("/api/v1/auth/password", json=change, headers=csrf(carol)).status_code == 200
        )

    assert error_code(admin.post(INSPECT, json={"token": token})) == "PASSWORD_LINK_INVALID"


def test_links_need_an_address_and_a_configured_email_module(
    admin: TestClient, make_client: ClientFactory
) -> None:
    no_email = _create_with_link(admin, email=None)
    assert error_code(no_email) == "USER_EMAIL_REQUIRED"

    plain = make_client()
    add_user(plain, "root", Role.ADMIN)
    login(plain, "root")
    unavailable = _create_with_link(plain)
    assert error_code(unavailable) == "PASSWORD_LINK_UNAVAILABLE"


def test_exactly_one_way_to_set_the_password_is_required(admin: TestClient) -> None:
    both = {
        "username": "dan",
        "displayName": "Dan",
        "email": "dan@example.test",
        "temporaryPassword": "temporary-password-1",
        "sendSetupLink": True,
    }
    neither = {"username": "dan", "displayName": "Dan"}

    assert admin.post(USERS, json=both, headers=csrf(admin)).status_code == 422
    assert admin.post(USERS, json=neither, headers=csrf(admin)).status_code == 422
