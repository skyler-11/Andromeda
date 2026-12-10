"""tools/check_frontend_bundle.py: the built frontend ships no source maps, leaked secrets or
internal addresses, and no markup the server's Content-Security-Policy would block.

The synthetic builds prove the checker catches each problem. A real build is checked when
ANDROMEDA_FRONTEND_DIST points at one, e.g. after
`npx vite build --outDir <temp> --emptyOutDir` in frontend/ (never frontend/dist, which the
end-to-end suite owns).
"""

import importlib.util
import os
import sys
from pathlib import Path
from types import ModuleType

import pytest

from app.platform.middleware import CSP_HEADER, SECURITY_HEADERS

SCRIPT = Path(__file__).resolve().parents[3] / "tools" / "check_frontend_bundle.py"
CLEAN_INDEX = """<!doctype html>
<html lang="en">
  <head>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <script type="module" crossorigin src="/assets/index-AbC123.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/react-AbC123.js">
    <link rel="stylesheet" crossorigin href="/assets/index-AbC123.css">
  </head>
  <body><div id="root"></div></body>
</html>
"""
# Real library code that must not be mistaken for a leak: React Router parses URLs against a bare
# localhost base, and `.internal` appears as a property name.
CLEAN_JS = (
    "let i=`http://localhost`;var _=new URL(`http://localhost`);this.internal=r;"
    'fetch("/api/v1/meta");const docs="https://react.dev/errors";'
    'const code="PASSWORD_CHANGE_REQUIRED";'
)


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("check_frontend_bundle", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # dataclasses look the module up while it loads
    spec.loader.exec_module(module)
    return module


bundle = _load()


@pytest.fixture
def build(tmp_path: Path) -> Path:
    site = tmp_path / "dist"
    (site / "assets").mkdir(parents=True)
    (site / "index.html").write_text(CLEAN_INDEX, encoding="utf-8")
    (site / "assets" / "index-AbC123.js").write_text(CLEAN_JS, encoding="utf-8")
    (site / "assets" / "react-AbC123.js").write_text("export{};", encoding="utf-8")
    (site / "assets" / "index-AbC123.css").write_text(
        "@font-face{src:url(/assets/inter-AbC123.woff2)}", encoding="utf-8"
    )
    (site / "favicon.svg").write_text("<svg/>", encoding="utf-8")
    return site


def _problems(site: Path, csp: str | None = None) -> list[str]:
    findings = bundle.check_build(site) if csp is None else bundle.check_build(site, csp)
    return [finding.problem for finding in findings]


def test_the_checker_assumes_the_policy_the_server_actually_sends() -> None:
    # If the server's CSP changes, the bundle check must judge markup against the new policy.
    assert bundle.DEFAULT_CSP == SECURITY_HEADERS[CSP_HEADER]


def test_a_clean_build_passes_without_false_positives(build: Path) -> None:
    assert _problems(build) == []
    assert bundle.main([str(build)]) == 0


@pytest.mark.parametrize(
    ("file", "content", "problem"),
    [
        ("assets/index-AbC123.js.map", "{}", "source map file"),
        ("assets/extra.js", "x();\n//# sourceMappingURL=extra.js.map", "source map reference"),
        ("assets/extra.css", "a{}/*# sourceMappingURL=extra.css.map */", "source map reference"),
        (
            "assets/extra.js",
            'fetch("http://localhost:8000/api/v1/meta")',
            "development server address",
        ),
        ("assets/extra.js", 'fetch("http://127.0.0.1/api")', "loopback URL"),
        ("assets/extra.js", 'const u="https://192.168.10.4/api"', "private network URL"),
        ("assets/extra.js", 'const u="https://reports.corp/api"', "internal host name"),
        ("assets/extra.js", 'const u="https://db.example.internal:1521"', "internal host name"),
        ("assets/extra.js", '"-----BEGIN RSA PRIVATE KEY-----"', "private key"),
        ("assets/extra.js", 'const k="AKIAABCDEFGHIJKLMNOP"', "cloud access key"),
        (
            "assets/extra.js",
            'const t="eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlLXZhbHVl"',
            "signed token",
        ),
        ("assets/extra.js", 'const d="oracle+oracledb://app:pw@db:1521/svc"', "connection string"),
        ("assets/extra.js", "const e=`AUTH_SECRET_KEY=abc123`", "server setting"),
        ("assets/extra.js", "const e=`SMTP_PASSWORD = hunter22`", "server setting"),
    ],
)
def test_source_maps_secrets_and_internal_addresses_are_reported(
    build: Path, file: str, content: str, problem: str
) -> None:
    (build / file).write_text(content, encoding="utf-8")

    assert problem in _problems(build)
    assert bundle.main([str(build)]) == 1


@pytest.mark.parametrize(
    ("markup", "problem"),
    [
        ("<script>window.config = {}</script>", "inline script blocked by CSP"),
        ('<script type="module">import "/x.js"</script>', "inline script blocked by CSP"),
        ('<img src="/a.png" onerror="alert(1)">', "inline event handler blocked by CSP"),
        ('<a href="javascript:void(0)">x</a>', "javascript: URL blocked by CSP"),
        ('<div style="color: red"></div>', "inline style attribute blocked by CSP"),
        ("<style>body { color: red }</style>", "inline <style> blocked by CSP"),
        (
            '<script src="https://cdn.example.test/lib.js"></script>',
            "script source not allowed by CSP",
        ),
        (
            '<link rel="stylesheet" href="https://fonts.example.test/a.css">',
            "style-src link not allowed by CSP",
        ),
    ],
)
def test_index_markup_the_csp_would_block_is_reported(
    build: Path, markup: str, problem: str
) -> None:
    index = build / "index.html"
    index.write_text(
        index.read_text(encoding="utf-8").replace("</head>", f"{markup}</head>"), encoding="utf-8"
    )

    assert _problems(build) == [problem]


def test_inline_markup_is_judged_against_the_given_policy(build: Path) -> None:
    index = build / "index.html"
    index.write_text(
        index.read_text(encoding="utf-8").replace("</head>", "<script>boot()</script></head>"),
        encoding="utf-8",
    )
    relaxed = "default-src 'self'; script-src 'self' 'unsafe-inline'"

    assert _problems(build, relaxed) == []
    # A JSON data block is never executed, so the policy does not apply to it.
    index.write_text(
        CLEAN_INDEX.replace("</head>", '<script type="application/json">{}</script></head>'),
        encoding="utf-8",
    )
    assert _problems(build) == []


def test_a_folder_without_a_loadable_app_fails(build: Path, tmp_path: Path) -> None:
    (build / "index.html").write_text("<html><body></body></html>", encoding="utf-8")

    assert _problems(build) == ["no same-origin script"]
    assert _problems(tmp_path / "missing") == ["not a frontend build"]


@pytest.mark.skipif(
    not os.environ.get("ANDROMEDA_FRONTEND_DIST"),
    reason="set ANDROMEDA_FRONTEND_DIST to a built frontend folder to check a real build",
)
def test_the_real_frontend_build_is_safe_to_ship() -> None:
    site = Path(os.environ["ANDROMEDA_FRONTEND_DIST"])

    findings = bundle.check_build(site)

    assert [str(finding) for finding in findings] == []
