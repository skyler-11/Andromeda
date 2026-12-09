"""Shared test helpers: fake clock, HTTPS client, user seeding and login."""

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi.testclient import TestClient
from httpx2 import Response
from starlette.types import ASGIApp

from app.platform.auth import passwords
from app.platform.auth.constants import CSRF_HEADER
from app.platform.auth.models import Role, User

TEST_SECRET = "test-secret-key-that-is-long-enough-0123456789"
PASSWORD = "correct horse battery"
ACCESS, REFRESH, CSRF = "andromeda_access", "andromeda_refresh", "andromeda_csrf"


@dataclass
class FakeClock:
    now: datetime = field(default_factory=lambda: datetime(2030, 1, 1, 9, 0, tzinfo=UTC))

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **delta: float) -> None:
        self.now += timedelta(**delta)


def https_client(app: ASGIApp, client_ip: str = "testclient") -> TestClient:
    # HTTPS so the client sends the Secure session cookies.
    return TestClient(
        app,
        base_url="https://testserver",
        raise_server_exceptions=False,
        client=(client_ip, 50000),
    )


def add_user(
    client: TestClient,
    username: str = "alice",
    role: Role = Role.USER,
    password: str = PASSWORD,
    **fields: Any,
) -> int:
    app: Any = client.app
    fields.setdefault("display_name", username.title())
    with app.state.database.session_factory() as session:
        user = User(
            username=username,
            password_hash=passwords.hash_password(password),
            role=role.value,
            **fields,
        )
        session.add(user)
        session.commit()
        return user.id


def login(client: TestClient, username: str = "alice", password: str = PASSWORD) -> Response:
    return client.post("/api/v1/auth/login", json={"username": username, "password": password})


def replace_cookie(client: TestClient, name: str, value: str) -> None:
    client.cookies.delete(name)
    client.cookies.set(name, value)


def csrf(client: TestClient) -> dict[str, str]:
    return {CSRF_HEADER: client.cookies.get(CSRF) or ""}


def error_code(response: Response) -> str:
    code: str = response.json()["error"]["errorCode"]
    return code
