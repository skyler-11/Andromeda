"""Check a built frontend before it ships: no source maps, no leaked secrets or internal addresses,
and nothing in index.html that the backend's Content-Security-Policy would block.

Usage: python tools/check_frontend_bundle.py <build-dir> [--csp "<policy>"]

Standard library only, so it runs in any CI job right after `npm run build`. Exits 1 and lists
every finding when the build is unsafe. The default policy must equal the backend's
`Content-Security-Policy` header; backend/tests/security/test_frontend_bundle.py enforces that.
"""

import argparse
import re
import sys
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path

DEFAULT_CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
    "font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; "
    "form-action 'self'; frame-ancestors 'none'"
)
TEXT_SUFFIXES = {".js", ".mjs", ".css", ".html", ".json", ".svg", ".txt", ".webmanifest"}

# Libraries legitimately contain a bare `http://localhost` as a URL-parsing base, so only
# addresses a developer would point at (ports, loopback IPs, private ranges) are flagged.
LEAK_PATTERNS: dict[str, re.Pattern[str]] = {
    "source map reference": re.compile(r"[#@]\s*sourceMappingURL="),
    "development server address": re.compile(
        r"(?:localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]):\d{2,5}", re.IGNORECASE
    ),
    "loopback URL": re.compile(r"https?://(?:127\.|0\.0\.0\.0|\[::1\])", re.IGNORECASE),
    "private network URL": re.compile(
        r"https?://(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+", re.IGNORECASE
    ),
    "internal host name": re.compile(
        r"https?://[\w.-]+\.(?:internal|local|localdomain|lan|corp|intranet|home\.arpa)\b",
        re.IGNORECASE,
    ),
    "private key": re.compile(r"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----"),
    "cloud access key": re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),
    "signed token": re.compile(r"\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}"),
    "connection string": re.compile(
        r"\b(?:sqlite|oracle(?:\+\w+)?|postgres(?:ql)?|mysql|mssql|redis|rediss|smtps?|amqp)"
        r"://[^\s\"'`]+",
        re.IGNORECASE,
    ),
    "server setting": re.compile(
        r"\b(?:AUTH_SECRET_KEY|APP_DATABASE_URL|[A-Z][A-Z0-9_]*_(?:SECRET|PASSWORD|API_KEY))"
        r"\s*=\s*[^\s\"'`,;)]"
    ),
}

_NON_SCRIPT_TYPES = {"application/json", "application/ld+json", "importmap", "speculationrules"}


@dataclass(frozen=True)
class Finding:
    path: str
    problem: str
    excerpt: str

    def __str__(self) -> str:
        return f"{self.path}: {self.problem}: {self.excerpt}"


def parse_csp(policy: str) -> dict[str, list[str]]:
    directives: dict[str, list[str]] = {}
    for part in policy.split(";"):
        tokens = part.split()
        if tokens:
            directives.setdefault(tokens[0].lower(), tokens[1:])
    return directives


def _sources(csp: dict[str, list[str]], directive: str) -> list[str]:
    return csp.get(directive, csp.get("default-src", []))


def _allows_inline(csp: dict[str, list[str]], directive: str) -> bool:
    return "'unsafe-inline'" in _sources(csp, directive)


def _allows_url(csp: dict[str, list[str]], directive: str, url: str) -> bool:
    """Same-origin URLs pass when 'self' is allowed; absolute ones need their origin listed."""
    sources = _sources(csp, directive)
    if not re.match(r"^(?:[a-z][a-z0-9+.-]*:|//)", url, re.IGNORECASE):
        return "'self'" in sources
    if url.startswith("data:"):
        return "data:" in sources
    origin = re.match(r"^(?:[a-z]+:)?//[^/]+", url, re.IGNORECASE)
    return origin is not None and any(origin.group(0).endswith(s) for s in sources if "." in s)


class _IndexAudit(HTMLParser):
    def __init__(self, csp: dict[str, list[str]]) -> None:
        super().__init__(convert_charrefs=True)
        self.csp = csp
        self.problems: list[tuple[str, str]] = []
        self.module_scripts = 0
        self._inline_script = False
        self._inline_style = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {name.lower(): value or "" for name, value in attrs}
        excerpt = self.get_starttag_text() or tag
        for name, value in values.items():
            if name.startswith("on") and not _allows_inline(self.csp, "script-src"):
                self.problems.append(("inline event handler blocked by CSP", excerpt))
            if value.strip().lower().startswith("javascript:"):
                self.problems.append(("javascript: URL blocked by CSP", excerpt))
        if "style" in values and not _allows_inline(self.csp, "style-src"):
            self.problems.append(("inline style attribute blocked by CSP", excerpt))
        if tag == "script":
            self._check_script(values, excerpt)
        elif tag == "style" and not _allows_inline(self.csp, "style-src"):
            self._inline_style = True
        elif tag == "link":
            self._check_link(values, excerpt)

    def _check_script(self, values: dict[str, str], excerpt: str) -> None:
        if values.get("type", "").lower() in _NON_SCRIPT_TYPES:
            return
        source = values.get("src")
        if source is None:
            self._inline_script = not _allows_inline(self.csp, "script-src")
        elif not _allows_url(self.csp, "script-src", source):
            self.problems.append(("script source not allowed by CSP", excerpt))
        else:
            self.module_scripts += 1

    def _check_link(self, values: dict[str, str], excerpt: str) -> None:
        relations = values.get("rel", "").lower().split()
        href = values.get("href", "")
        directive = (
            "style-src"
            if "stylesheet" in relations
            else "script-src"
            if "modulepreload" in relations
            else None
        )
        if directive and href and not _allows_url(self.csp, directive, href):
            self.problems.append((f"{directive} link not allowed by CSP", excerpt))

    def handle_data(self, data: str) -> None:
        if self._inline_script and data.strip():
            self.problems.append(("inline script blocked by CSP", data.strip()[:80]))
        if self._inline_style and data.strip():
            self.problems.append(("inline <style> blocked by CSP", data.strip()[:80]))

    def handle_endtag(self, tag: str) -> None:
        if tag == "script":
            self._inline_script = False
        elif tag == "style":
            self._inline_style = False


def _excerpt(text: str, start: int, end: int) -> str:
    return text[max(0, start - 30) : end + 30].replace("\n", " ")


def check_build(build_dir: Path, csp: str = DEFAULT_CSP) -> list[Finding]:
    findings: list[Finding] = []
    index = build_dir / "index.html"
    if not index.is_file():
        return [Finding(str(build_dir), "not a frontend build", "index.html is missing")]
    for path in sorted(p for p in build_dir.rglob("*") if p.is_file()):
        relative = path.relative_to(build_dir).as_posix()
        if path.suffix == ".map":
            findings.append(Finding(relative, "source map file", path.name))
            continue
        if path.suffix.lower() not in TEXT_SUFFIXES:
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        for problem, pattern in LEAK_PATTERNS.items():
            for match in pattern.finditer(text):
                findings.append(
                    Finding(relative, problem, _excerpt(text, match.start(), match.end()))
                )
    audit = _IndexAudit(parse_csp(csp))
    audit.feed(index.read_text(encoding="utf-8", errors="replace"))
    audit.close()
    findings += [Finding("index.html", problem, excerpt) for problem, excerpt in audit.problems]
    if audit.module_scripts == 0:
        findings.append(Finding("index.html", "no same-origin script", "the app would not load"))
    return findings


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("build_dir", type=Path)
    parser.add_argument("--csp", default=DEFAULT_CSP, help="the policy the server sends")
    args = parser.parse_args(argv)
    findings = check_build(args.build_dir, args.csp)
    for finding in findings:
        print(f"FAIL {finding}")  # noqa: T201
    if not findings:
        print(f"OK {args.build_dir}: no source maps, leaks or CSP-blocked markup")  # noqa: T201
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
