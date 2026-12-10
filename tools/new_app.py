"""Turn a fresh clone of the Andromeda template into a new app.

Run it once, in a clean clone, before the app's first commit:

    python tools/new_app.py --name "Leave Planner" [--short-name leave_planner]
        [--remove-requests | --keep-requests] [--dry-run] [--yes]

It edits only files the app owns (settings examples, the frontend build settings, the app
changelog and, with --remove-requests, the example feature and its wiring), so later template
updates merge without conflicts. It renames the `origin` remote to `template` and never commits.
Python 3.12+, standard library only.
"""

# A command-line tool: printing is its interface.
# ruff: noqa: T201

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE_SHORT_NAME = "andromeda"
TEMPLATE_BRANCH = "main"
APP_VERSION = "0.1.0"
# Same rule as PlatformSettings.short_name (backend/app/platform/settings.py).
SHORT_NAME = re.compile(r"[a-z][a-z0-9_]{0,30}")
SHORT_NAME_MAX = 31
# .env parsers treat these specially (comments, quotes, interpolation, escapes, line breaks).
UNSAFE_NAME = re.compile(r"[#\"'$\\`\x00-\x1f\x7f]")
NAME_MAX = 60
ROOT_MARKERS = (
    "ANDROMEDA_CHANGELOG.md",
    "CHANGELOG.md",
    "backend/.env.example",
    "backend/app/platform",
    "frontend/src/platform",
)
ENV_EXAMPLES = ("backend/.env.example", "deploy/server/env.server.example")
FRONTEND_ENV = "frontend/.env"
FRONTEND_ENV_HEADER = (
    "# Public build-time settings, committed on purpose. VITE_ values reach every browser,\n"
    "# so never put a password, key or internal address here.\n"
)
# Where the app version lives (docs/RELEASING.md); lock files carry the project's own version.
VERSION_SOURCES = (
    ("backend/app/version.py", r'(APP_VERSION = ")([^"]+)(")', True),
    ("backend/pyproject.toml", r'(?m)(^version = ")([^"]+)(")', True),
    ("backend/uv.lock", r'(name = "andromeda-backend"\nversion = ")([^"]+)(")', False),
    ("frontend/package.json", r'(?m)(^  "version": ")([^"]+)(")', True),
    (
        "frontend/package-lock.json",
        r'("name": "andromeda-frontend",\n\s*"version": ")([^"]+)(")',
        False,
    ),
)
REQUESTS_PATHS = (
    "backend/app/features/requests",
    "backend/tests/features/test_requests.py",
    "frontend/src/features/requests",
    "e2e/tests/requests.spec.ts",
)
DROP_REQUESTS = 'op.drop_table("requests")'


class InitError(Exception):
    """A reason to stop before anything is changed."""


@dataclass
class Change:
    path: str  # relative to the repository root, with forward slashes
    why: str
    text: str | None = None  # new content; None deletes the file or folder


# --- Pure helpers (unit-tested in backend/tests/unit/test_new_app.py) ---------------------------


def validate_name(name: str) -> str:
    cleaned = " ".join(name.split())
    if not cleaned:
        raise InitError("--name must not be empty.")
    if len(cleaned) > NAME_MAX or UNSAFE_NAME.search(cleaned):
        raise InitError(
            f"--name must be at most {NAME_MAX} characters without # \" ' $ \\ ` "
            "or control characters."
        )
    return cleaned


def validate_short_name(short_name: str) -> str:
    if not SHORT_NAME.fullmatch(short_name):
        raise InitError(
            f"--short-name {short_name!r} must start with a lowercase letter and use only a-z, "
            f"0-9 and _, up to {SHORT_NAME_MAX} characters."
        )
    if short_name == TEMPLATE_SHORT_NAME:
        raise InitError(f"--short-name must not be {TEMPLATE_SHORT_NAME!r}, the template's own.")
    return short_name


def derive_short_name(name: str) -> str:
    """'Leave Planner' -> 'leave_planner'; accents are dropped, other characters become _."""
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    short = re.sub(r"[^a-z0-9]+", "_", ascii_name.lower()).strip("_")
    short = short[:SHORT_NAME_MAX].rstrip("_")
    if not short or not short[0].isalpha():
        raise InitError(
            f"Cannot derive a short name from {name!r}: it must start with a letter a-z. "
            "Pass one with --short-name, e.g. --short-name my_app."
        )
    return validate_short_name(short)


def read_env_value(text: str, key: str) -> str | None:
    match = re.search(rf"(?m)^[ \t]*{re.escape(key)}[ \t]*=[ \t]*(.*?)[ \t]*$", text)
    return match.group(1).strip("\"'") if match else None


def set_env_value(text: str, key: str, value: str) -> str:
    """Replace the first `KEY=...` line, keeping every other line and comment as it was."""
    pattern = re.compile(rf"(?m)^([ \t]*{re.escape(key)}[ \t]*=).*$")
    if not pattern.search(text):
        raise InitError(f"{key} was not found.")
    return pattern.sub(lambda match: f"{match.group(1)}{value}", text, count=1)


def reset_changelog(text: str) -> str:
    """The title and introduction, without the "Starting a new app?" note, and an empty
    `## [Unreleased]`."""
    head = re.split(r"(?m)^## ", text, maxsplit=1)[0]
    head = re.sub(r"(?m)^> \*\*Starting a new app\?\*\*.*\n(?:>.*\n?)*", "", head)
    return head.rstrip() + "\n\n## [Unreleased]\n"


def remove_line(text: str, line: str, *, blank_after: bool = False) -> str:
    pattern = re.escape(line) + r"[ \t]*\n" + (r"(?:[ \t]*\n)?" if blank_after else "")
    updated, count = re.subn(rf"(?m)^{pattern}", "", text, count=1)
    if not count:
        raise InitError(f"Expected line not found: {line}")
    return updated


def replace_once(text: str, old: str, new: str) -> str:
    if old not in text:
        raise InitError(f"Expected text not found: {old}")
    return text.replace(old, new, 1)


def remove_markdown_section(text: str, heading: str) -> str:
    """Remove from the line starting with `heading` up to the next `## ` heading."""
    pattern = rf"(?ms)^{re.escape(heading)}.*?(?=^## )"
    updated, count = re.subn(pattern, "", text, count=1)
    if not count:
        raise InitError(f"Section not found: {heading}")
    return updated


# --- Files and git --------------------------------------------------------------------------


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def write(path: str, text: str) -> None:
    target = ROOT / path
    # Keep the file's own line endings; new files use LF like the repository.
    crlf = target.exists() and b"\r\n" in target.read_bytes()
    target.write_text(text, encoding="utf-8", newline="\r\n" if crlf else "\n")


def git(*args: str, check: bool = True) -> str:
    try:
        result = subprocess.run(  # noqa: S603 - fixed git arguments, no shell
            ["git", "-C", str(ROOT), *args],  # noqa: S607 - git is resolved from PATH on purpose
            capture_output=True,
            text=True,
        )
    except FileNotFoundError as error:
        raise InitError("git was not found on PATH; it is needed for a clone-based app.") from error
    if check and result.returncode != 0:
        raise InitError(f"git {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout.strip()


def check_preconditions() -> None:
    missing = [marker for marker in ROOT_MARKERS if not (ROOT / marker).exists()]
    if missing:
        raise InitError(
            f"{ROOT} is not the Andromeda template root (missing {', '.join(missing)})."
        )
    top = git("rev-parse", "--show-toplevel", check=False)
    if not top or Path(top).resolve() != ROOT:
        raise InitError(f"{ROOT} is not the root of a git clone; clone the template first.")
    if git("status", "--porcelain"):
        raise InitError("The git working tree has changes; commit or stash them first.")
    current = read_env_value(read("backend/.env.example"), "APP_SHORT_NAME")
    if current != TEMPLATE_SHORT_NAME:
        raise InitError(
            f"This clone was already initialised (backend/.env.example has APP_SHORT_NAME="
            f"{current}). Run this only once, on a fresh clone of the template."
        )


# --- The plan -------------------------------------------------------------------------------


def edit(path: str, why: str, change: Callable[[str], str]) -> Change:
    try:
        return Change(path, why, change(read(path)))
    except InitError as error:
        raise InitError(f"{path}: {error} Was the template changed?") from error


def identity_changes(name: str, short_name: str) -> list[Change]:
    changes = [
        edit(
            path,
            "APP_NAME and APP_SHORT_NAME",
            lambda text: set_env_value(
                set_env_value(text, "APP_NAME", name), "APP_SHORT_NAME", short_name
            ),
        )
        for path in ENV_EXAMPLES
    ]
    why = "VITE_APP_SHORT_NAME: the browser-storage prefix"
    if (ROOT / FRONTEND_ENV).exists():
        changes.append(
            edit(FRONTEND_ENV, why, lambda t: set_env_value(t, "VITE_APP_SHORT_NAME", short_name))
        )
    else:
        content = f"{FRONTEND_ENV_HEADER}VITE_APP_SHORT_NAME={short_name}\n"
        changes.append(Change(FRONTEND_ENV, why + " (new file)", content))
    changes.append(edit("CHANGELOG.md", "the app's own, empty changelog", reset_changelog))
    return changes


def version_changes() -> list[Change]:
    changes = []
    for path, pattern, required in VERSION_SOURCES:
        text = read(path) if (ROOT / path).exists() else ""
        found = re.findall(pattern, text)
        if not found:
            if required:
                raise InitError(f"{path}: the app version was not found.")
            continue
        if any(version != APP_VERSION for _, version, _ in found):
            updated = re.sub(pattern, lambda m: f"{m.group(1)}{APP_VERSION}{m.group(3)}", text)
            changes.append(Change(path, f"app version {APP_VERSION}", updated))
    return changes


def _backend_wiring(text: str) -> str:
    text = remove_line(text, "from app.features import requests")
    text = remove_line(text, "    requests.register(registrar)")
    return re.sub(r'\n\n`requests` is an example;[^\n]*\n"""', '"""', text)


def _frontend_features(text: str) -> str:
    text = remove_line(text, "import { requestsFeature } from './requests'", blank_after=True)
    text = re.sub(
        r"/\*\*\n \* This app's own pages\. `requests` is an example;.*?\*/",
        '/** This app\'s own pages. See "Adding a feature" in docs/frontend-design-system.md. */',
        text,
        flags=re.DOTALL,
    )
    return replace_once(text, "[requestsFeature]", "[]")


def _frontend_help(text: str) -> str:
    line = "import { REQUESTS_HELP } from './requests/requests.help'"
    return replace_once(remove_line(text, line, blank_after=True), "[REQUESTS_HELP]", "[]")


def requests_changes() -> list[Change]:
    """The steps in backend/app/features/requests/README.md that are file edits."""
    removed = [Change(path, "Requests example removed") for path in REQUESTS_PATHS]
    return removed + [
        edit("backend/app/features/__init__.py", "Requests no longer registered", _backend_wiring),
        edit(
            "backend/app/migrations/env.py",
            "Requests models no longer imported",
            lambda t: remove_line(t, "import app.features.requests.models  # noqa: F401"),
        ),
        edit(
            "CONTRACT.md",
            "section 9a (Requests) removed",
            lambda t: remove_markdown_section(t, "## 9a. Example app feature: Requests"),
        ),
        edit("frontend/src/features/index.ts", "Requests pages removed", _frontend_features),
        edit("frontend/src/features/help.ts", "Requests help removed", _frontend_help),
    ]


def plan_remote() -> tuple[str, str]:
    """(git action or "", note) for pointing the clone at the template under the name `template`."""
    remotes = git("remote").split()
    if "template" in remotes:
        return "", "The `template` remote already exists; remotes left as they are."
    if "origin" in remotes:
        return "rename", "Rename remote `origin` to `template` (template updates come from it)."
    return "", "No `origin` remote; add the template later: git remote add template <template URL>"


# --- Running --------------------------------------------------------------------------------


def apply(changes: list[Change]) -> None:
    for change in changes:
        target = ROOT / change.path
        if change.text is not None:
            write(change.path, change.text)
        elif target.is_dir():
            shutil.rmtree(target)
        elif target.exists():
            target.unlink()


def rename_remote() -> None:
    branch = git("branch", "--show-current")
    git("remote", "rename", "origin", "template")
    if branch:
        # Otherwise a plain `git push` would push the app's commits to the template.
        git("branch", "--unset-upstream", branch, check=False)


def run(tool: str, args: list[str], folder: str, env: dict[str, str] | None = None) -> bool:
    print(f"  ({folder}) {Path(tool).stem} {' '.join(args)}", flush=True)
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [tool, *args], cwd=ROOT / folder, env=env, capture_output=True, text=True, errors="replace"
    )
    if result.returncode != 0:  # The tools are chatty; show their output only when they fail.
        print(result.stdout + result.stderr, file=sys.stderr)
    return result.returncode == 0


def drop_requests_migration(uv: str) -> str | None:
    """Generate the drop-table revision against a scratch database; return an error or None."""
    versions = ROOT / "backend/app/migrations/versions"
    before = set(versions.glob("*.py"))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as scratch:
        url = f"sqlite:///{(Path(scratch) / 'scratch.db').as_posix()}"
        env = {**os.environ, "APP_DATABASE_URL": url}
        message = ["revision", "--autogenerate", "-m", "remove requests example"]
        if not run(uv, ["run", "alembic", "upgrade", "head"], "backend", env) or not run(
            uv, ["run", "alembic", *message], "backend", env
        ):
            return "alembic failed"
    created = sorted(set(versions.glob("*.py")) - before)
    if len(created) != 1 or DROP_REQUESTS not in created[0].read_text(encoding="utf-8"):
        return f"the new revision does not contain {DROP_REQUESTS}; review it"
    print(f"  created {created[0].relative_to(ROOT).as_posix()} with {DROP_REQUESTS}.")
    return None


def regenerate_after_removal() -> list[str]:
    """Run the migration and contract steps if the tools are installed; return what is left."""
    uv, npm = shutil.which("uv"), shutil.which("npm")
    backend_ready = bool(uv) and (ROOT / "backend/.venv").is_dir()
    frontend_ready = bool(npm) and (ROOT / "frontend/node_modules").is_dir()
    left = []
    if uv and backend_ready:
        print("\nRemoving the requests table and regenerating the API contract:")
        error = drop_requests_migration(uv)
        if error:
            raise InitError(f"Creating the drop-table migration failed: {error}.")
        if not run(uv, ["run", "python", "-m", "app.openapi_export"], "backend"):
            raise InitError("uv run python -m app.openapi_export failed.")
    else:
        left += [
            "backend:  uv run alembic upgrade head   (a database at head is needed next)",
            'backend:  uv run alembic revision --autogenerate -m "remove requests example"'
            f"   (check it contains {DROP_REQUESTS})",
            "backend:  uv run python -m app.openapi_export",
        ]
    if npm and frontend_ready and not left:
        if not run(npm, ["run", "gen:api"], "frontend"):
            raise InitError("npm run gen:api failed.")
    else:
        left.append("frontend: npm run gen:api")
    return left


# --- Command line ---------------------------------------------------------------------------


def parse_args(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n\n")[0])
    parser.add_argument("--name", required=True, help='Display name, e.g. "Leave Planner".')
    parser.add_argument(
        "--short-name", help="Identifier, e.g. leave_planner (default: from --name)."
    )
    requests = parser.add_mutually_exclusive_group()
    requests.add_argument("--remove-requests", dest="requests", action="store_const", const=False)
    requests.add_argument("--keep-requests", dest="requests", action="store_const", const=True)
    parser.add_argument("--dry-run", action="store_true", help="Show the changes; write nothing.")
    parser.add_argument("--yes", action="store_true", help="Do not ask for confirmation.")
    return parser.parse_args(argv)


def ask(question: str) -> bool:
    return input(f"{question} [y/N] ").strip().lower() in {"y", "yes"}


def keep_requests(choice: bool | None) -> bool:
    if choice is not None:
        return choice
    if not sys.stdin.isatty():
        raise InitError("Pass --keep-requests or --remove-requests (no terminal to ask).")
    return not ask("Remove the Requests example feature (code, tests, contract section)?")


def print_plan(name: str, short: str, changes: list[Change], remote_note: str) -> None:
    print(f"\nNew app: {name} (short name: {short}), app version {APP_VERSION}")
    print("Platform code, tests, CI and the template's platform version stay as they are.\n")
    for change in changes:
        action = "delete" if change.text is None else "edit  "
        print(f"  {action} {change.path}  - {change.why}")
    print(f"  git    {remote_note}")


def print_next_steps(name: str, left: list[str]) -> None:
    branch = git("branch", "--show-current") or "main"
    steps = [
        "backend:  copy .env.example to .env (local settings; never committed)",
        "backend:  uv sync",
        "frontend: npm ci        e2e: npm ci",
        *left,
        "backend:  uv run alembic upgrade head",
        "backend:  uv run python -m app.manage create-superadmin --username admin",
        "Run the checks in AGENTS.md.",
        "git remote add origin <your app's repository URL>",
        f'git add -A ; git commit -m "Start {name} from Andromeda" ; git push -u origin {branch}',
    ]
    print("\nNext steps:")
    for number, step in enumerate(steps, 1):
        print(f"  {number}. {step}")
    print(
        f"\nTemplate updates later: git fetch template --tags ; "
        f"git merge template/{TEMPLATE_BRANCH}\n"
        "then read ANDROMEDA_CHANGELOG.md. This script did not commit anything."
    )


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        name = validate_name(args.name)
        short = validate_short_name(args.short_name) if args.short_name else derive_short_name(name)
        check_preconditions()
        keep = keep_requests(args.requests)
        changes = identity_changes(name, short) + version_changes()
        if not keep:
            changes += requests_changes()
        remote_action, remote_note = plan_remote()
        print_plan(name, short, changes, remote_note)
        if args.dry_run:
            print("\nDry run: nothing was changed.")
            return 0
        if not args.yes:
            if not sys.stdin.isatty():
                raise InitError("Pass --yes to apply without a terminal to confirm in.")
            if not ask("\nApply these changes?"):
                print("Nothing was changed.")
                return 1
        apply(changes)
        if remote_action == "rename":
            rename_remote()
        try:
            left = [] if keep else regenerate_after_removal()
        except InitError as error:
            raise InitError(
                f"{error} The file changes were already made: fix the cause and run the remaining "
                "steps in backend/app/features/requests/README.md (git history still has it), or "
                "start again with: git checkout -- . ; git clean -fd"
                + (" ; git remote rename template origin" if remote_action == "rename" else "")
            ) from error
    except InitError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    renamed = "Remote `origin` is now `template`." if remote_action == "rename" else remote_note
    print(f"\nDone: {len(changes)} file changes for {name}. {renamed}")
    print_next_steps(name, left)
    return 0


if __name__ == "__main__":
    sys.exit(main())
