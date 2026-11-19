"""Release consistency: version sources agree and each template version has a changelog entry."""

import json
import re
import tomllib
from pathlib import Path

from app.platform.version import PLATFORM_VERSION
from app.version import APP_VERSION

REPO_ROOT = Path(__file__).resolve().parents[3]
SEMVER = re.compile(r"^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$")


def test_versions_are_semver() -> None:
    assert SEMVER.match(APP_VERSION)
    assert SEMVER.match(PLATFORM_VERSION)


def test_app_version_matches_backend_and_frontend_manifests() -> None:
    pyproject = tomllib.loads((REPO_ROOT / "backend" / "pyproject.toml").read_text("utf-8"))
    package = json.loads((REPO_ROOT / "frontend" / "package.json").read_text("utf-8"))

    assert pyproject["project"]["version"] == APP_VERSION
    assert package["version"] == APP_VERSION


def test_platform_version_has_changelog_entry() -> None:
    changelog = (REPO_ROOT / "ANDROMEDA_CHANGELOG.md").read_text("utf-8")

    assert re.search(
        rf"^## \[{re.escape(PLATFORM_VERSION)}\] - \d{{4}}-\d{{2}}-\d{{2}}$",
        changelog,
        re.MULTILINE,
    )
