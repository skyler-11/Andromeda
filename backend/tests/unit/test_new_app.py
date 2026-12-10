"""tools/new_app.py: the pure text rules it applies when turning a template clone into an app."""

import importlib.util
import sys
from pathlib import Path
from types import ModuleType

import pytest

SCRIPT = Path(__file__).resolve().parents[3] / "tools" / "new_app.py"


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("new_app", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # dataclasses look the module up while it loads
    spec.loader.exec_module(module)
    return module


new_app = _load()


@pytest.mark.parametrize(
    ("name", "short"),
    [
        ("Leave Planner", "leave_planner"),
        ("  HR -- Onboarding (v2) ", "hr_onboarding_v2"),
        ("Café Orders", "cafe_orders"),
        ("A" * 40, "a" * 31),
    ],
)
def test_short_name_is_derived_from_the_display_name(name: str, short: str) -> None:
    assert new_app.derive_short_name(name) == short


@pytest.mark.parametrize("name", ["2026 Budget", "!!!", "Andromeda"])
def test_underivable_or_template_short_names_are_refused(name: str) -> None:
    with pytest.raises(new_app.InitError):
        new_app.derive_short_name(name)


@pytest.mark.parametrize("short", ["Leave", "leave-planner", "_x", "a" * 32, "andromeda"])
def test_explicit_short_names_follow_the_settings_pattern(short: str) -> None:
    with pytest.raises(new_app.InitError):
        new_app.validate_short_name(short)


@pytest.mark.parametrize("name", ["", "   ", "Costs # Q1", 'Say "hi"', "Price $5", "x" * 61])
def test_display_names_that_env_files_cannot_hold_are_refused(name: str) -> None:
    with pytest.raises(new_app.InitError):
        new_app.validate_name(name)


def test_env_rewrite_changes_only_the_named_setting() -> None:
    text = "# APP_NAME is shown in the title\nAPP_NAME=Andromeda\nAPP_SHORT_NAME=andromeda\n"

    updated = new_app.set_env_value(text, "APP_NAME", "Leave Planner")

    assert updated == text.replace("APP_NAME=Andromeda", "APP_NAME=Leave Planner")
    assert new_app.read_env_value(updated, "APP_SHORT_NAME") == "andromeda"
    with pytest.raises(new_app.InitError):
        new_app.set_env_value(text, "APP_PORT", "8000")


def test_changelog_reset_keeps_the_introduction_only() -> None:
    text = (
        "# Changelog\n\nAll notable changes.\n\nThe format follows Keep a Changelog.\n\n"
        "> **Starting a new app?** Replace these notes\n> with your own.\n\n"
        "## [Unreleased]\n\n### Added\n\n- Sample\n\n## [0.1.0] - 2026-11-19\n\n- First\n"
    )

    assert new_app.reset_changelog(text) == (
        "# Changelog\n\nAll notable changes.\n\nThe format follows Keep a Changelog.\n\n"
        "## [Unreleased]\n"
    )


def test_template_update_instructions_use_template_default_branch(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(new_app, "git", lambda *_args, **_kwargs: "feature/app")

    new_app.print_next_steps("Leave Planner", [])

    output = capsys.readouterr().out
    assert "git push -u origin feature/app" in output
    assert "git merge template/main" in output
    assert "git merge template/feature/app" not in output
