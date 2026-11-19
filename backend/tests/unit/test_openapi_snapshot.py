from pathlib import Path

from app.openapi_export import render_schema

SNAPSHOT = Path(__file__).resolve().parents[2] / "openapi.json"


def test_committed_openapi_schema_is_current() -> None:
    """Frontend types are generated from openapi.json; a stale file means contract drift."""
    assert SNAPSHOT.exists(), "Run: uv run python -m app.openapi_export"
    assert SNAPSHOT.read_text(encoding="utf-8") == render_schema(), (
        "openapi.json is stale. Run: uv run python -m app.openapi_export, "
        "then in frontend: npm run gen:api"
    )
