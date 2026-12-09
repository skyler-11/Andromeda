"""Display preferences are saved on the account and follow the user to other devices."""

from fastapi.testclient import TestClient

from tests.helpers import add_user, csrf, https_client, login

PREFERENCES = "/api/v1/auth/preferences"
DEFAULTS = {
    "theme": "system",
    "accent": None,
    "customAccent": None,
    "layout": "sidebar",
    "density": "comfortable",
}


def test_preferences_start_as_defaults_and_follow_the_user(client: TestClient) -> None:
    add_user(client, "alice")
    laptop = https_client(client.app)
    assert login(laptop).json()["data"]["preferences"] == DEFAULTS
    chosen = {
        "theme": "dark",
        "accent": "custom",
        "customAccent": "#12AB9f",
        "layout": "top",
        "density": "compact",
    }

    saved = laptop.put(PREFERENCES, json=chosen, headers=csrf(laptop))

    assert saved.json()["data"]["preferences"] == chosen
    phone = https_client(client.app)
    assert login(phone).json()["data"]["preferences"] == chosen
    assert phone.get("/api/v1/auth/me").json()["data"]["preferences"] == chosen


def test_preferences_are_validated_and_need_csrf(client: TestClient) -> None:
    add_user(client, "alice")
    login(client)

    for bad in (
        {"theme": "neon"},
        {"accent": "Red Alert"},
        {"customAccent": "red"},
        {"layout": "floating"},
        {"density": "tiny"},
    ):
        assert client.put(PREFERENCES, json=bad, headers=csrf(client)).status_code == 422
    assert client.put(PREFERENCES, json={"theme": "dark"}).status_code == 403
