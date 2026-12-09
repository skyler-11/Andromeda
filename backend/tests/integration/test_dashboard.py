"""Home dashboard: role-scoped platform cards plus cards from enabled modules."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app.modules.audit import AUDIT
from app.modules.email import EMAIL
from app.platform.auth.models import Role
from tests.helpers import FakeClock, add_user, error_code, login

DASHBOARD = "/api/v1/dashboard"
# Cards from the platform and template modules. App features add their own, which these tests
# ignore so that adding a feature never breaks them.
PLATFORM_AND_MODULE_CARDS = {
    "accounts",
    "active_sessions",
    "locked_accounts",
    "password_change_pending",
    "failed_sign_ins_24h",
    "email_failed",
}


def _cards(client: TestClient) -> dict[str, dict[str, object]]:
    response = client.get(DASHBOARD)
    assert response.status_code == 200, response.text
    cards = response.json()["data"]["cards"]
    return {card["key"]: card for card in cards if card["key"] in PLATFORM_AND_MODULE_CARDS}


def test_dashboard_requires_sign_in(client: TestClient) -> None:
    response = client.get(DASHBOARD)
    assert response.status_code == 401
    assert error_code(response) == "NOT_AUTHENTICATED"


def test_users_see_no_administrative_counts(client: TestClient) -> None:
    add_user(client, "alice")
    login(client, "alice")

    assert _cards(client) == {}


def test_admin_counts_are_limited_to_the_accounts_they_manage(
    client: TestClient, clock: FakeClock
) -> None:
    add_user(client, "root", Role.SUPER_ADMIN)
    add_user(client, "boss", Role.ADMIN)
    add_user(client, "alice")
    add_user(client, "bob", is_active=False)
    add_user(client, "carol", must_change_password=True)
    clock.advance(seconds=1)
    add_user(client, "dave", locked_until=clock.now.replace(year=2031))
    login(client, "alice")

    login(client, "root")
    everything = _cards(client)
    assert everything["accounts"]["value"] == 6
    assert everything["accounts"]["description"] == "5 active"
    assert everything["active_sessions"]["value"] == 2
    assert everything["locked_accounts"]["value"] == 1
    assert everything["locked_accounts"]["tone"] == "danger"
    assert everything["password_change_pending"]["value"] == 1

    login(client, "boss")
    scoped = _cards(client)
    assert scoped["accounts"]["value"] == 4  # USER accounts only
    assert scoped["active_sessions"]["value"] == 1


def test_enabled_modules_add_their_cards(
    make_client: Callable[..., TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("EMAIL_SMTP_HOST", "smtp.example.test")
    monkeypatch.setenv("EMAIL_FROM_ADDRESS", "app@example.test")
    monkeypatch.setenv("EMAIL_POLL_SECONDS", "3600")
    client = make_client(catalog=(AUDIT, EMAIL), modules=["audit", "email"])
    add_user(client, "root", Role.ADMIN)
    login(client, "root", "wrong-password")
    login(client, "root")

    cards = _cards(client)

    assert cards["failed_sign_ins_24h"]["value"] == 1
    assert cards["failed_sign_ins_24h"]["href"] == "/admin/audit"
    assert cards["email_failed"]["value"] == 0
    assert cards["email_failed"]["tone"] == "success"


def test_disabled_modules_add_no_cards(make_client: Callable[..., TestClient]) -> None:
    client = make_client(catalog=(AUDIT, EMAIL))
    add_user(client, "root", Role.ADMIN)
    login(client, "root")

    assert set(_cards(client)) == {
        "accounts",
        "active_sessions",
        "locked_accounts",
        "password_change_pending",
    }
