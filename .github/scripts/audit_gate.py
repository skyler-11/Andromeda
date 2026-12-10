"""Dependency-audit gate shared by CI and local runs.

    python .github/scripts/audit_gate.py python        # every package pinned in backend/uv.lock
    python .github/scripts/audit_gate.py npm frontend  # every package in frontend/package-lock.json
    python .github/scripts/audit_gate.py npm e2e

Policy (see SECURITY.md):
- npm: fail on HIGH and CRITICAL advisories; lower severities are listed but do not fail.
- Python: pip-audit reports no severity, so any advisory fails (stricter than the npm gate).
- Either can be accepted for a limited time in .github/audit-exceptions.toml. An exception
  needs a reason, an owner and a review_by date at most MAX_EXCEPTION_DAYS ahead; once that
  date has passed the exception stops applying and the gate fails until it is renewed or fixed.

Run from anywhere in the repository. Needs Python 3.11+ (tomllib), uv for the Python audit and
npm for the npm audits. Nothing is installed into the project and no install scripts run.
Exit codes: 0 pass, 1 failing advisories, 2 the audit could not run or the exceptions are invalid.
"""

# ruff: noqa: T201 - a command-line gate reports on stdout.

from __future__ import annotations

import datetime as dt
import json
import shutil
import subprocess
import sys
import tempfile
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXCEPTIONS_FILE = ROOT / ".github" / "audit-exceptions.toml"
UV_LOCK = ROOT / "backend" / "uv.lock"
# Pinned so the gate behaves the same everywhere; bump deliberately (Dependabot cannot see it).
PIP_AUDIT = "pip-audit@2.10.1"
FAILING_NPM_SEVERITIES = {"high", "critical"}
MAX_EXCEPTION_DAYS = 90
REQUIRED_FIELDS = ("id", "ecosystem", "package", "reason", "owner", "review_by")
ECOSYSTEMS = ("python", "npm")


class GateError(Exception):
    """The audit could not run or the exceptions file is invalid (exit code 2)."""


def load_exceptions(ecosystem: str, today: dt.date) -> set[str]:
    """IDs of the valid, unexpired exceptions for one ecosystem; invalid entries are errors."""
    if not EXCEPTIONS_FILE.exists():
        return set()
    data = tomllib.loads(EXCEPTIONS_FILE.read_text(encoding="utf-8"))
    active: set[str] = set()
    for index, entry in enumerate(data.get("exception", []), start=1):
        missing = [field for field in REQUIRED_FIELDS if not entry.get(field)]
        if missing:
            raise GateError(f"{EXCEPTIONS_FILE.name} entry {index}: missing {', '.join(missing)}")
        if entry["ecosystem"] not in ECOSYSTEMS:
            raise GateError(f"{entry['id']}: ecosystem must be one of {', '.join(ECOSYSTEMS)}")
        review_by = entry["review_by"]
        if not isinstance(review_by, dt.date):
            raise GateError(f"{entry['id']}: review_by must be a TOML date such as 2027-01-31")
        if review_by > today + dt.timedelta(days=MAX_EXCEPTION_DAYS):
            raise GateError(
                f"{entry['id']}: review_by is more than {MAX_EXCEPTION_DAYS} days ahead"
            )
        if entry["ecosystem"] != ecosystem:
            continue
        if review_by < today:
            print(
                f"EXPIRED exception {entry['id']} ({entry['package']}), review_by {review_by}: "
                "no longer applied; fix the dependency or renew the exception."
            )
            continue
        active.add(str(entry["id"]))
    return active


def locked_python_packages() -> list[str]:
    """Every registry package in uv.lock, for every platform, extra and dependency group."""
    lock = tomllib.loads(UV_LOCK.read_text(encoding="utf-8"))
    pins = [
        f"{package['name']}=={package['version']}"
        for package in lock.get("package", [])
        if "registry" in package.get("source", {})
    ]
    if not pins:
        raise GateError(f"no registry packages found in {UV_LOCK}")
    return pins


def audit_python(exceptions: set[str]) -> int:
    uvx = shutil.which("uvx")
    if uvx is None:
        raise GateError("uvx not found; install uv")
    pins = locked_python_packages()
    with tempfile.TemporaryDirectory() as folder:
        requirements = Path(folder) / "requirements.txt"
        requirements.write_text("\n".join(pins) + "\n", encoding="utf-8")
        # --no-deps --disable-pip: audit exactly these pins; resolve and install nothing.
        # Markers are dropped on purpose so Windows-only and Linux-only packages are both audited.
        command = [
            uvx,
            PIP_AUDIT,
            "-r",
            str(requirements),
            "--no-deps",
            "--disable-pip",
            "--strict",
            "--progress-spinner",
            "off",
        ]
        for vuln_id in sorted(exceptions):
            command += ["--ignore-vuln", vuln_id]
        print(
            f"pip-audit: {len(pins)} packages from backend/uv.lock, "
            f"{len(exceptions)} active exception(s)",
            flush=True,
        )
        result = subprocess.run(command, cwd=ROOT, check=False)  # noqa: S603 - fixed arguments
    return 0 if result.returncode == 0 else 1


def npm_advisories(report: dict[str, object]) -> dict[str, tuple[str, str, str]]:
    """Map advisory ID to (severity, package, title) from `npm audit --json` (npm 7+)."""
    vulnerabilities = report.get("vulnerabilities")
    if not isinstance(vulnerabilities, dict):
        raise GateError(f"unexpected npm audit output: {json.dumps(report)[:500]}")
    found: dict[str, tuple[str, str, str]] = {}
    for vulnerability in vulnerabilities.values():
        for via in vulnerability.get("via", []):
            if not isinstance(via, dict):  # a string only names another vulnerable package
                continue
            url = str(via.get("url") or "")
            vuln_id = url.rstrip("/").rsplit("/", 1)[-1] if url else str(via.get("source"))
            found[vuln_id] = (str(via.get("severity")), str(via.get("name")), str(via.get("title")))
    return found


def audit_npm(folder: str, exceptions: set[str]) -> int:
    project = ROOT / folder
    if not (project / "package-lock.json").is_file():
        raise GateError(f"{folder}/package-lock.json not found")
    npm = shutil.which("npm")
    if npm is None:
        raise GateError("npm not found")
    # Reads package-lock.json only: no node_modules, no install scripts. Dev dependencies are
    # included because they build the shipped bundle and run on developer and CI machines.
    result = subprocess.run(  # noqa: S603 - fixed arguments
        [npm, "audit", "--json"], cwd=project, capture_output=True, text=True, check=False
    )
    try:
        report = json.loads(result.stdout)
    except json.JSONDecodeError as error:
        raise GateError(
            f"npm audit failed ({result.returncode}): {result.stderr.strip()}"
        ) from error
    if "error" in report:
        raise GateError(f"npm audit failed: {json.dumps(report['error'])[:500]}")
    advisories = npm_advisories(report)
    failing = 0
    for vuln_id, (severity, package, title) in sorted(advisories.items()):
        if vuln_id in exceptions:
            verdict = "accepted"
        elif severity in FAILING_NPM_SEVERITIES:
            verdict, failing = "FAIL", failing + 1
        else:
            verdict = "info"
        print(f"  [{verdict}] {severity:<8} {vuln_id} {package}: {title}")
    print(
        f"npm audit {folder}: {len(advisories)} advisories, {failing} failing "
        "(high/critical without an active exception)"
    )
    return 1 if failing else 0


def main(argv: list[str]) -> int:
    valid = (argv == ["python"]) or (len(argv) == 2 and argv[0] == "npm")
    if not valid:
        print(__doc__)
        return 2
    try:
        exceptions = load_exceptions(argv[0], dt.date.today())
        if argv[0] == "python":
            return audit_python(exceptions)
        return audit_npm(argv[1], exceptions)
    except GateError as error:
        print(f"AUDIT GATE ERROR: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
