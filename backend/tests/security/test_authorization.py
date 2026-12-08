"""Authorization dependencies, route guard coverage and secret configuration."""

from collections.abc import Callable
from pathlib import Path
from typing import Annotated, Any

import pytest
from fastapi import APIRouter, Depends
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.main import create_app
from app.platform.auth.dependencies import CurrentUser, authenticated_principal, require_role
from app.platform.auth.models import Role, User
from app.platform.auth.service import AuthConfigError, Principal
from app.platform.settings import AuthSettings, PlatformSettings
from tests.helpers import add_user, csrf, error_code, login

# Every API route not listed here must require a signed-in user. Add new public routes
# deliberately, with a reason.
PUBLIC_ROUTES = {
    ("GET", "/api/v1/health/live"),
    ("GET", "/api/v1/health/ready"),
    ("GET", "/api/v1/meta"),
    ("POST", "/api/v1/auth/login"),
    ("POST", "/api/v1/auth/refresh"),  # authenticated by the refresh cookie plus CSRF
    ("POST", "/api/v1/auth/logout"),  # idempotent; checks CSRF when a session exists
}

probe = APIRouter(prefix="/probe")


@probe.get("/user")
def user_route(user: CurrentUser) -> dict[str, str]:
    return {"role": user.role}


@probe.get("/admin")
def admin_route(
    user: Annotated[Principal, Depends(require_role(Role.ADMIN))],
) -> dict[str, str]:
    return {"role": user.role}


@probe.post("/write")
def write_route(user: CurrentUser) -> dict[str, str]:
    return {"role": user.role}


@pytest.fixture
def guarded(make_client: Callable[..., TestClient]) -> TestClient:
    return make_client(routers=(probe,))


def _depends_on(dependant: Any, target: object) -> bool:
    return any(dep.call is target or _depends_on(dep, target) for dep in dependant.dependencies)


def test_every_non_public_route_requires_authentication(guarded: TestClient) -> None:
    app: Any = guarded.app
    unguarded = [
        (method, route.path)
        for route in app.routes
        if isinstance(route, APIRoute)
        for method in route.methods or ()
        if (method, route.path) not in PUBLIC_ROUTES
        and not _depends_on(route.dependant, authenticated_principal)
    ]

    assert unguarded == []


@pytest.mark.parametrize(
    ("role", "admin_status"),
    [(Role.USER, 403), (Role.ADMIN, 200), (Role.SUPER_ADMIN, 200)],
)
def test_role_ranking(guarded: TestClient, role: Role, admin_status: int) -> None:
    add_user(guarded, role=role)
    login(guarded)

    assert guarded.get("/api/v1/probe/user").status_code == 200
    admin = guarded.get("/api/v1/probe/admin")
    assert admin.status_code == admin_status
    if admin_status == 403:
        assert error_code(admin) == "FORBIDDEN"


def test_role_change_applies_to_existing_session(guarded: TestClient) -> None:
    user_id = add_user(guarded, role=Role.ADMIN)
    login(guarded)
    assert guarded.get("/api/v1/probe/admin").status_code == 200

    app: Any = guarded.app
    with app.state.database.engine.begin() as connection:
        connection.execute(update(User).where(User.id == user_id).values(role=Role.USER.value))

    assert guarded.get("/api/v1/probe/admin").status_code == 403


def test_unsafe_methods_require_csrf_on_protected_routes(guarded: TestClient) -> None:
    add_user(guarded)
    login(guarded)

    assert error_code(guarded.post("/api/v1/probe/write")) == "CSRF_FAILED"
    assert guarded.post("/api/v1/probe/write", headers=csrf(guarded)).status_code == 200


def test_pending_password_change_blocks_other_routes(guarded: TestClient) -> None:
    add_user(guarded, must_change_password=True)
    login(guarded)

    response = guarded.get("/api/v1/probe/user")

    assert response.status_code == 403
    assert error_code(response) == "PASSWORD_CHANGE_REQUIRED"
    assert guarded.get("/api/v1/auth/me").status_code == 200


def test_production_requires_secret_key(tmp_path: Path) -> None:
    settings = PlatformSettings(
        _env_file=None,
        environment="production",
        database_url=f"sqlite:///{(tmp_path / 'app.db').as_posix()}",
        auth=AuthSettings(_env_file=None),
    )

    with pytest.raises(AuthConfigError, match="AUTH_SECRET_KEY"):
        create_app(settings, module_catalog=())


def test_short_secret_key_is_rejected() -> None:
    with pytest.raises(ValueError, match="at least 32"):
        AuthSettings(_env_file=None, secret_key="too-short")


def test_blank_secret_key_in_env_file_means_unset(tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("AUTH_SECRET_KEY=\n", encoding="utf-8")

    assert AuthSettings(_env_file=env_file).secret_key is None
