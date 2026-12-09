"""Request-level hardening: startup guard, size limits, rate limits and security headers."""

from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.platform.auth.models import Role
from app.platform.rate_limit import SlidingWindowLimiter, client_key, network_of, normalize_ip
from app.platform.settings import AuthSettings, PlatformSettings
from app.platform.startup_checks import UnsafeConfigurationError, production_problems
from tests.helpers import TEST_SECRET, add_user, csrf, error_code, https_client, login

ClientFactory = Callable[..., TestClient]


def _production(
    tmp_path: Path, auth: dict[str, Any] | None = None, **values: Any
) -> PlatformSettings:
    settings: dict[str, Any] = {
        "environment": "production",
        "database_url": f"sqlite:///{(tmp_path / 'prod.db').as_posix()}",
        "auth": AuthSettings(_env_file=None, secret_key=TEST_SECRET, **(auth or {})),
        **values,
    }
    return PlatformSettings(_env_file=None, **settings)


def test_safe_production_settings_start(tmp_path: Path) -> None:
    settings = _production(tmp_path, public_url="https://app.example.test")

    assert production_problems(settings) == []
    create_app(settings, module_catalog=())


def test_unsafe_production_settings_are_refused_with_every_reason(tmp_path: Path) -> None:
    settings = _production(
        tmp_path,
        auth={"cookie_secure": False, "lockout_threshold": 0},
        database_url="sqlite://",
        rate_limit_enabled=False,
        public_url="http://app.example.test",
    )

    with pytest.raises(UnsafeConfigurationError) as refused:
        create_app(settings, module_catalog=())
    message = str(refused.value)
    for setting in (
        "AUTH_COOKIE_SECURE",
        "APP_RATE_LIMIT_ENABLED",
        "AUTH_LOCKOUT_THRESHOLD",
        "APP_DATABASE_URL",
        "APP_PUBLIC_URL",
    ):
        assert setting in message


def test_development_settings_are_not_policed(tmp_path: Path) -> None:
    settings = PlatformSettings(_env_file=None, environment="development", rate_limit_enabled=False)
    assert production_problems(settings) == []


def test_oversized_bodies_and_urls_are_refused_before_routing(make_client: ClientFactory) -> None:
    client = make_client(max_body_bytes=2048, max_url_length=300)

    declared = client.post("/api/v1/auth/login", content=b"x" * 4096)
    assert declared.status_code == 413
    assert error_code(declared) == "BODY_TOO_LARGE"
    assert declared.json()["requestId"] == declared.headers["X-Request-ID"]

    def chunks() -> Iterator[bytes]:
        for _ in range(8):
            yield b"y" * 512

    streamed = client.post("/api/v1/auth/login", content=chunks())
    assert streamed.status_code == 413

    long_url = client.get("/api/v1/meta?q=" + "a" * 400)
    assert long_url.status_code == 414
    assert error_code(long_url) == "URL_TOO_LONG"


def test_malformed_json_is_a_validation_error_not_a_crash(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/login",
        content=b'{"username": ',
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert error_code(response) == "VALIDATION_FAILED"


def test_api_requests_are_rate_limited_per_client(make_client: ClientFactory) -> None:
    client = make_client(rate_limit_enabled=True, rate_limit_per_minute=3)

    statuses = [client.get("/api/v1/meta").status_code for _ in range(4)]

    assert statuses == [200, 200, 200, 429]
    limited = client.get("/api/v1/meta")
    assert error_code(limited) == "RATE_LIMITED"
    assert int(limited.headers["Retry-After"]) >= 1
    assert client.get("/api/v1/health/live").status_code == 200  # probes are exempt


def test_rate_limit_headers_report_the_allowance(make_client: ClientFactory) -> None:
    client = make_client(rate_limit_enabled=True, rate_limit_per_minute=10)

    response = client.get("/api/v1/meta")

    assert response.headers["RateLimit-Limit"] == "10"
    assert response.headers["RateLimit-Remaining"] == "9"


def test_sign_in_is_limited_per_client_and_per_username(make_client: ClientFactory) -> None:
    client = make_client(
        rate_limit_enabled=True,
        auth={"login_rate_per_minute": 100, "login_user_rate_per_minute": 2},
    )
    add_user(client, "alice")

    statuses = [login(client, "alice", "wrong-password").status_code for _ in range(3)]

    assert statuses == [401, 401, 429]
    assert login(client, "bob", "wrong-password").status_code == 401  # another name is unaffected
    # The per-name limit is per network, so it cannot be used to block the owner elsewhere.
    elsewhere = https_client(client.app, client_ip="198.51.100.20")
    assert login(elsewhere, "alice").status_code == 200


def test_browser_reports_have_their_own_allowance(make_client: ClientFactory) -> None:
    client = make_client(
        rate_limit_enabled=True, telemetry_rate_per_minute=2, auth={"sensitive_rate_per_minute": 1}
    )
    vitals = {"items": [{"name": "LCP", "value": 1000, "page": "/"}]}
    report = {"kind": "error", "message": "boom", "path": "/"}

    statuses = [
        client.post("/api/v1/client-metrics", json=vitals).status_code,
        client.post("/api/v1/client-errors", json=report).status_code,
        client.post("/api/v1/client-metrics", json=vitals).status_code,
    ]

    assert statuses == [202, 202, 429]
    # Reports used up only their own allowance, not the one for refresh or password changes.
    assert client.post("/api/v1/auth/refresh").status_code != 429


def test_readiness_is_rate_limited_but_liveness_is_not(make_client: ClientFactory) -> None:
    client = make_client(rate_limit_enabled=True, rate_limit_per_minute=2)

    ready = [client.get("/api/v1/health/ready").status_code for _ in range(3)]

    assert ready == [200, 200, 429]
    assert client.get("/api/v1/health/live").status_code == 200


def test_names_with_control_characters_are_refused(client: TestClient) -> None:
    add_user(client, "root", Role.ADMIN)
    login(client, "root")
    body = {
        "username": "eve",
        "displayName": "Eve\nClick https://evil.test",
        "temporaryPassword": "temporary-password-1",
    }

    response = client.post("/api/v1/admin/users", json=body, headers=csrf(client))

    assert response.status_code == 422
    details = response.json()["error"]["details"]
    assert [(d["loc"][-1], d["type"]) for d in details] == [("displayName", "control_characters")]


def test_sliding_window_forgives_gradually_and_bounds_memory() -> None:
    now = [0.0]
    limiter = SlidingWindowLimiter(limit=4, window_seconds=60, max_keys=2, clock=lambda: now[0])

    assert [limiter.hit("a").allowed for _ in range(5)] == [True, True, True, True, False]
    now[0] = 90.0  # half of the previous window still counts: 4 * 0.5 = 2 used
    assert [limiter.hit("a").allowed for _ in range(3)] == [True, True, False]
    now[0] = 200.0
    assert limiter.hit("a").allowed

    for key in ("b", "c", "d"):
        limiter.hit(key)
    assert len(limiter._windows) == 2


def test_flooding_new_keys_does_not_reset_a_blocked_client() -> None:
    limiter = SlidingWindowLimiter(limit=2, max_keys=3, clock=lambda: 0.0)
    limiter.hit("attacker")
    limiter.hit("attacker")

    for index in range(10):
        limiter.hit(f"spoof-{index}")

    assert not limiter.hit("attacker").allowed


def test_ipv6_clients_are_limited_per_64_but_ipv4_per_address() -> None:
    assert client_key("2001:db8:1:2::5") == client_key("2001:db8:1:2:ffff::9")
    assert client_key("203.0.113.7") != client_key("203.0.113.8")


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("203.0.113.7:51234", "203.0.113.7"),
        ("203.0.113.7", "203.0.113.7"),
        ("[2001:db8::1]:443", "2001:db8::1"),
        (None, "unknown"),
    ],
)
def test_client_addresses_drop_ports_added_by_the_proxy(raw: str | None, expected: str) -> None:
    assert normalize_ip(raw) == expected


def test_clients_are_grouped_by_network() -> None:
    assert network_of("203.0.113.7") == network_of("203.0.113.200") == "203.0.113.0/24"
    assert network_of("2001:db8:1:2::5") == "2001:db8:1:2::/64"


def test_responses_carry_csp_and_production_adds_hsts(
    make_client: ClientFactory, tmp_path: Path
) -> None:
    development = make_client()
    response = development.get("/api/v1/meta")
    csp = response.headers["Content-Security-Policy"]
    assert "script-src 'self'" in csp
    assert "frame-ancestors 'none'" in csp
    assert "unsafe-inline" not in csp
    assert "Strict-Transport-Security" not in response.headers
    # The development API docs page loads its scripts from a CDN, so it is exempt.
    assert "Content-Security-Policy" not in development.get("/api/v1/docs").headers

    production = make_client(environment="production", rate_limit_enabled=True)
    assert (
        production.get("/api/v1/meta").headers["Strict-Transport-Security"].startswith("max-age=")
    )
