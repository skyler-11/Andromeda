"""Maintenance mode, System Health and request metrics."""

from collections.abc import Callable
from typing import Any

from fastapi import APIRouter
from fastapi.testclient import TestClient

from app.platform.auth.models import Role
from app.platform.ops.metrics import RequestMetrics
from tests.helpers import add_user, csrf, error_code, https_client, login

ClientFactory = Callable[..., TestClient]
MAINTENANCE = "/api/v1/admin/maintenance"
SYSTEM = "/api/v1/admin/system"


def _signed_in(client: TestClient, username: str, role: Role = Role.USER) -> TestClient:
    add_user(client, username, role)
    signed_in = https_client(client.app)
    assert login(signed_in, username).status_code == 200
    return signed_in


def _maintenance(root: TestClient, enabled: bool, message: str | None = None) -> Any:
    body = {"enabled": enabled, "message": message}
    return root.put(MAINTENANCE, json=body, headers=csrf(root))


def test_maintenance_lets_administrators_in_and_keeps_everyone_else_out(
    client: TestClient,
) -> None:
    root = _signed_in(client, "root", Role.SUPER_ADMIN)
    admin = _signed_in(client, "admin", Role.ADMIN)
    user = _signed_in(client, "alice")
    add_user(client, "bob")

    switched = _maintenance(root, True, "  Upgrading until 18:00  ")
    assert switched.json()["data"]["changedBy"] == "root"

    refused = user.get("/api/v1/dashboard")
    assert refused.status_code == 503
    assert error_code(refused) == "MAINTENANCE"
    assert refused.json()["message"] == "Upgrading until 18:00"
    assert user.get("/api/v1/auth/me").status_code == 200  # so the app knows who is waiting
    assert admin.get("/api/v1/dashboard").status_code == 200
    assert error_code(login(https_client(client.app), "bob")) == "MAINTENANCE"
    link = client.post("/api/v1/auth/password-link/inspect", json={"token": "x" * 43})
    assert error_code(link) == "MAINTENANCE"
    meta = client.get("/api/v1/meta").json()["data"]["maintenance"]
    assert (meta["enabled"], meta["message"]) == (True, "Upgrading until 18:00")

    _maintenance(root, False)

    assert user.get("/api/v1/dashboard").status_code == 200
    assert login(https_client(client.app), "bob").status_code == 200


def test_maintenance_survives_a_restart_and_only_superadmins_switch_it(
    make_client: ClientFactory, make_settings: Callable[..., Any]
) -> None:
    client = make_client()
    root = _signed_in(client, "root", Role.SUPER_ADMIN)
    admin = _signed_in(client, "admin", Role.ADMIN)
    assert _maintenance(admin, True).status_code == 403
    _maintenance(root, True)

    app: Any = client.app
    restarted = make_client(database_url=app.state.settings.database_url)

    assert restarted.get("/api/v1/meta").json()["data"]["maintenance"]["enabled"] is True


def test_system_health_reports_status_jobs_and_route_timings(make_client: ClientFactory) -> None:
    failing = APIRouter()

    @failing.get("/boom/{item_id}")
    def boom(item_id: int) -> None:
        raise RuntimeError(f"secret detail {item_id}")

    client = make_client(routers=(failing,))
    root = _signed_in(client, "root", Role.SUPER_ADMIN)
    admin = _signed_in(client, "admin", Role.ADMIN)
    root.get("/api/v1/boom/42", headers={"X-Request-ID": "trace-1"})

    response = root.get(SYSTEM)
    data = response.json()["data"]

    assert response.headers["X-Response-Time"].endswith("ms")
    assert admin.get(SYSTEM).status_code == 403
    assert data["database"]["up"] is True
    assert data["app"]["environment"] == "test"
    assert "cleanup" in [job["name"] for job in data["jobs"]]
    routes = {(r["method"], r["route"]): r for r in data["routes"]}
    assert routes[("GET", "/api/v1/boom/{item_id}")]["serverErrors"] == 1
    assert not any("42" in route for _, route in routes)
    assert data["recentErrors"][0] == {
        "at": data["recentErrors"][0]["at"],
        "requestId": "trace-1",
        "method": "GET",
        "route": "/api/v1/boom/{item_id}",
        "error": "RuntimeError",
    }
    assert data["backupsAvailable"] is False


def test_routes_under_a_prefix_with_parameters_are_named_without_raw_values(
    make_client: ClientFactory,
) -> None:
    projects = APIRouter(prefix="/projects/{project_id}")

    @projects.get("/items/{item_id}")
    def item(project_id: int, item_id: int) -> dict[str, int]:
        return {"item": item_id}

    client = make_client(routers=(projects,))
    root = _signed_in(client, "root", Role.SUPER_ADMIN)
    for project in (7, 8):
        client.get(f"/api/v1/projects/{project}/items/12345")

    routes = [r["route"] for r in root.get(SYSTEM).json()["data"]["routes"]]

    assert "/api/v1/projects/{project_id}/items/{item_id}" in routes
    assert not any("12345" in route or "/7/" in route for route in routes)


def test_metrics_report_percentiles_and_bound_unknown_methods() -> None:
    metrics = RequestMetrics()
    for duration in range(1, 101):
        metrics.record("GET", "/a", 200, float(duration))
    metrics.record("BREW", "/a", 500, 1.0)

    stats = {(s.method, s.route): s for s in metrics.routes()}

    get = stats[("GET", "/a")]
    assert (get.count, get.p50_ms, get.p95_ms, get.p99_ms, get.max_ms) == (
        100,
        51.0,
        95.0,
        99.0,
        100.0,
    )
    assert stats[("OTHER", "/a")].server_errors == 1
