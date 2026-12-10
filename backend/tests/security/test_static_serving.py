"""Hosting the built frontend (`APP_STATIC_DIR`): headers, caching, API isolation and traversal.

Traversal attempts are sent as raw ASGI requests: an HTTP client normalises `..` before sending,
so it would never deliver the attack. The scope carries the percent-decoded path, as Uvicorn
gives it to the app.
"""

from collections.abc import Callable
from pathlib import Path
from typing import Any
from urllib.parse import unquote

import anyio
import pytest
from fastapi.testclient import TestClient
from starlette.types import ASGIApp, Message

from app.platform.constants import REQUEST_ID_HEADER
from app.platform.middleware import CSP_HEADER, SECURITY_HEADERS

ClientFactory = Callable[..., TestClient]
INDEX = "<!doctype html><html><body><div id=root></div></body></html>"
SECRET = "OUTSIDE-STATIC-DIR-SECRET"
IMMUTABLE = "public, max-age=31536000, immutable"


@pytest.fixture
def site(tmp_path: Path) -> Path:
    root = tmp_path / "www" / "static"
    (root / "assets" / "nested").mkdir(parents=True)
    (root / "index.html").write_text(INDEX, encoding="utf-8")
    (root / "assets" / "index-AbC123.js").write_text("export{};", encoding="utf-8")
    (root / "assets" / "nested" / "font.woff2").write_text("font", encoding="utf-8")
    (root / "favicon.svg").write_text("<svg/>", encoding="utf-8")
    (root / ".env").write_text(SECRET, encoding="utf-8")
    (root / "assets" / ".secret").write_text(SECRET, encoding="utf-8")
    (tmp_path / "www" / "outside.txt").write_text(SECRET, encoding="utf-8")
    (tmp_path / "outside.txt").write_text(SECRET, encoding="utf-8")
    return root


@pytest.fixture
def spa(make_client: ClientFactory, site: Path) -> TestClient:
    return make_client(static_dir=site)


def _raw_get(client: TestClient, raw_path: bytes) -> tuple[int, dict[str, str], str]:
    app: ASGIApp = client.app

    async def call() -> list[Message]:
        scope: dict[str, Any] = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": "GET",
            "scheme": "https",
            "server": ("testserver", 443),
            "client": ("testclient", 50000),
            "root_path": "",
            "path": unquote(raw_path.decode("latin-1")),
            "raw_path": raw_path,
            "query_string": b"",
            "headers": [(b"host", b"testserver")],
        }
        sent: list[Message] = []
        requested = False

        async def receive() -> Message:
            # The body once; afterwards the connection stays open, as a real client's would.
            # File responses keep listening for a disconnect and are cancelled when done.
            nonlocal requested
            if requested:
                await anyio.sleep_forever()
            requested = True
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(message: Message) -> None:
            sent.append(message)

        with anyio.fail_after(10):
            await app(scope, receive, send)
        return sent

    # The client's event loop, which the app's lifespan started on.
    messages = client.portal.call(call)  # type: ignore[union-attr]
    start = messages[0]
    headers = {k.decode().lower(): v.decode() for k, v in start["headers"]}
    body = b"".join(m.get("body", b"") for m in messages[1:])
    return start["status"], headers, body.decode("utf-8", errors="replace")


@pytest.mark.parametrize(
    ("path", "cache"),
    [
        ("/", "no-cache"),
        ("/index.html", "no-cache"),
        ("/admin/users?tab=1", "no-cache"),  # client route: the SPA fallback
        ("/favicon.svg", "no-cache"),
        ("/assets/index-AbC123.js", IMMUTABLE),
        # Only files directly in assets/ carry content hashes from the build.
        ("/assets/nested/font.woff2", "no-cache"),
    ],
)
def test_frontend_responses_carry_security_headers_and_the_right_cache_policy(
    spa: TestClient, path: str, cache: str
) -> None:
    response = spa.get(path)

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == cache
    for name, value in SECURITY_HEADERS.items():
        assert response.headers[name] == value
    assert response.headers[REQUEST_ID_HEADER]


def test_a_missing_hashed_asset_is_a_json_404_that_is_never_cached_forever(
    spa: TestClient,
) -> None:
    response = spa.get("/assets/index-Stale999.js")

    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")
    assert "immutable" not in response.headers.get("Cache-Control", "")
    assert response.headers[CSP_HEADER] == SECURITY_HEADERS[CSP_HEADER]


@pytest.mark.parametrize(
    ("method", "path", "status"),
    [
        ("GET", "/api/v1/does-not-exist", 404),
        ("GET", "/api/v1/admin/does-not-exist/deeper", 404),
        ("GET", "/api/v2/anything", 404),
        ("GET", "/api", 404),
        ("GET", "/api/", 404),
        ("GET", "/api/v1/index.html", 404),
        ("DELETE", "/api/v1/does-not-exist", 405),
        ("POST", "/api/v1/does-not-exist", 405),
    ],
)
def test_unknown_api_paths_are_json_errors_not_the_frontend(
    spa: TestClient, method: str, path: str, status: int
) -> None:
    response = spa.request(method, path)

    assert response.status_code == status
    assert response.headers["content-type"].startswith("application/json")
    assert INDEX not in response.text
    body = response.json()
    assert (body["status"], body["code"]) == ("error", status)
    assert body["requestId"] == response.headers[REQUEST_ID_HEADER]


def test_an_encoded_slash_cannot_route_an_api_path_to_the_frontend(spa: TestClient) -> None:
    status, headers, body = _raw_get(spa, b"/api%2Fv1%2Fdoes-not-exist")

    assert status == 404
    assert headers["content-type"].startswith("application/json")
    assert INDEX not in body


TRAVERSALS = [
    b"/../outside.txt",
    b"/../../outside.txt",
    b"/%2e%2e/outside.txt",
    b"/%2E%2E%2Foutside.txt",
    b"/..%2f..%2foutside.txt",
    b"/assets/..%2f..%2foutside.txt",
    b"/assets/%2e%2e/%2e%2e/%2e%2e/outside.txt",
    b"/..%5coutside.txt",
    b"/..%5c..%5coutside.txt",
    b"/assets\\..\\..\\outside.txt",
    b"/assets/..\\..\\..\\outside.txt",
    b"/%252e%252e/outside.txt",
    b"/.env",
    b"/%2eenv",
    b"/assets/.secret",
    b"/assets/%2esecret",
    b"/a/%00b",
]


@pytest.mark.parametrize("raw_path", TRAVERSALS, ids=[p.decode() for p in TRAVERSALS])
def test_traversal_never_serves_files_outside_the_static_folder(
    spa: TestClient, raw_path: bytes
) -> None:
    status, headers, body = _raw_get(spa, raw_path)

    assert SECRET not in body
    # Either a plain 404 or the SPA shell; nothing else may come back.
    assert (status, body) == (200, INDEX) or status == 404
    assert headers["x-content-type-options"] == "nosniff"


def test_an_absolute_path_never_escapes_the_static_folder(spa: TestClient, site: Path) -> None:
    outside = (site.parent.parent / "outside.txt").resolve().as_posix()
    # POSIX "/tmp/x" arrives as "//tmp/x"; Windows "C:/x" as "/C:/x". Both join as absolute.
    raw = ("/" + outside).encode()

    status, _, body = _raw_get(spa, raw)

    assert SECRET not in body
    assert (status, body) == (200, INDEX) or status == 404


def test_a_symlink_out_of_the_static_folder_is_not_followed(
    make_client: ClientFactory, site: Path
) -> None:
    link = site / "assets" / "linked.txt"
    try:
        link.symlink_to(site.parent.parent / "outside.txt")
    except OSError:
        pytest.skip("creating symlinks needs extra privileges on this system")
    client = make_client(static_dir=site)

    response = client.get("/assets/linked.txt")

    assert SECRET not in response.text
    assert response.status_code == 404
