"""Calendar permissions, shared dates and recurring exceptions."""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from fastapi.testclient import TestClient

from app.modules.calendar import CALENDAR
from app.platform.auth.models import Role
from tests.helpers import add_user, csrf, https_client, login

URL = "/api/v1/calendar"


def _client(make_client: Callable[..., TestClient]) -> tuple[TestClient, TestClient]:
    app = make_client(catalog=(CALENDAR,), modules=["calendar"])
    add_user(app, "admin", Role.ADMIN)
    add_user(app, "user", Role.USER)
    admin, user = https_client(app.app), https_client(app.app)
    assert login(admin, "admin").status_code == 200
    assert login(user, "user").status_code == 200
    return admin, user


def _event(**values: object) -> dict[str, object]:
    return {
        "title": "Annual closure",
        "description": "A shared holiday",
        "startDate": "2028-02-29",
        "endDate": "2028-03-01",
        "annual": True,
        "nonWorking": True,
        **values,
    }


def _list(client: TestClient, start: str, end: str) -> dict[str, Any]:
    response = client.get(URL, params={"start": start, "end": end})
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert isinstance(data, dict)
    return data


def test_optional_module_and_permissions(make_client: Callable[..., TestClient]) -> None:
    disabled = make_client(catalog=(CALENDAR,))
    assert disabled.get(URL).status_code == 404
    admin, user = _client(make_client)
    assert admin.post(f"{URL}/events", json=_event()).status_code == 403
    assert user.post(f"{URL}/events", json=_event(), headers=csrf(user)).status_code == 403
    response = admin.post(f"{URL}/events", json=_event(), headers=csrf(admin))
    assert response.status_code == 201
    assert response.headers["x-request-id"]
    assert _list(user, "2028-02-01", "2028-03-31")["items"][0]["title"] == "Annual closure"
    assert _list(user, "2029-02-01", "2029-03-31")["items"] == []


def test_recurring_exceptions_restore_and_conflict(make_client: Callable[..., TestClient]) -> None:
    admin, user = _client(make_client)
    event = admin.post(f"{URL}/events", json=_event(), headers=csrf(admin)).json()["data"]
    event_id = event["id"]
    path = f"{URL}/events/{event_id}"
    occurrence = f"{path}/occurrences/2028-02-29"
    edit = {
        **_event(startDate="2028-03-04", endDate="2028-03-05", title="Moved"),
        "version": event["version"],
    }
    assert admin.put(occurrence, json=edit, headers=csrf(admin)).status_code == 200
    moved = _list(user, "2028-03-01", "2028-03-31")["items"]
    assert [(item["title"], item["startDate"]) for item in moved] == [("Moved", "2028-03-04")]
    current = admin.get(path).json()["data"]
    changed = {
        **_event(startDate="2028-03-02", endDate="2028-03-03"),
        "version": current["version"],
    }
    assert (
        admin.put(path, json=changed, headers=csrf(admin)).json()["error"]["errorCode"]
        == "CALENDAR_EXCEPTIONS_EXIST"
    )
    assert (
        admin.delete(
            f"{path}/exceptions/2028-02-29",
            params={"version": current["version"]},
            headers=csrf(admin),
        ).status_code
        == 200
    )
    assert _list(user, "2028-02-01", "2028-03-31")["items"][0]["title"] == "Annual closure"
    assert admin.put(path, json=changed, headers=csrf(admin)).status_code == 409


def test_cancel_one_occurrence_and_working_days(make_client: Callable[..., TestClient]) -> None:
    admin, user = _client(make_client)
    event = admin.post(
        f"{URL}/events",
        json=_event(startDate="2026-12-30", endDate="2027-01-02"),
        headers=csrf(admin),
    ).json()["data"]
    path = f"{URL}/events/{event['id']}"
    assert (
        admin.delete(
            f"{path}/occurrences/2026-12-30",
            params={"version": event["version"]},
            headers=csrf(admin),
        ).status_code
        == 200
    )
    assert _list(user, "2027-01-01", "2027-01-31")["items"] == []
    assert len(_list(user, "2027-12-01", "2028-01-31")["items"]) == 1
    week = _list(user, "2027-01-01", "2027-01-31")["week"]
    assert week["workingDays"] == [0, 1, 2, 3, 4]
    saved = admin.put(
        f"{URL}/week",
        json={"workingDays": [0, 2, 4], "version": week["version"]},
        headers=csrf(admin),
    )
    assert saved.status_code == 200
    assert saved.json()["data"]["version"] > week["version"]
    stale = admin.put(
        f"{URL}/week",
        json={"workingDays": [1], "version": week["version"]},
        headers=csrf(admin),
    )
    assert stale.status_code == 409
    assert _list(user, "2027-01-01", "2027-01-31")["week"]["workingDays"] == [0, 2, 4]
    assert admin.get(f"{URL}/series").json()["data"]["items"][0]["id"] == event["id"]
    assert user.get(f"{URL}/series").status_code == 403


def test_invalid_ranges_are_rejected(make_client: Callable[..., TestClient]) -> None:
    admin, user = _client(make_client)
    for data in (_event(title=" "), _event(startDate="2026-01-01", endDate="2027-01-02")):
        assert admin.post(f"{URL}/events", json=data, headers=csrf(admin)).status_code == 422
    assert user.get(URL, params={"start": "2026-01-01", "end": "2026-12-31"}).status_code == 400


def test_concurrent_occurrence_changes_do_not_overwrite(
    make_client: Callable[..., TestClient],
) -> None:
    admin, _ = _client(make_client)
    event = admin.post(f"{URL}/events", json=_event(), headers=csrf(admin)).json()["data"]
    other = https_client(admin.app)
    assert login(other, "admin").status_code == 200
    path = f"{URL}/events/{event['id']}/occurrences/2028-02-29"

    def save(client: TestClient, title: str) -> int:
        body = {**_event(title=title), "version": event["version"]}
        return client.put(path, json=body, headers=csrf(client)).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(save, admin, "First")
        second = pool.submit(save, other, "Second")
        assert sorted([first.result(), second.result()]) == [200, 409]
    assert len(admin.get(f"{URL}/events/{event['id']}/exceptions").json()["data"]) == 1
