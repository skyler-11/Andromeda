"""Write the OpenAPI schema used to generate frontend API types.

Usage: uv run python -m app.openapi_export [output-path]
"""

import json
import sys
from pathlib import Path

from app.main import create_app
from app.platform.settings import PlatformSettings

DEFAULT_OUTPUT = Path("openapi.json")


def build_schema() -> dict[str, object]:
    settings = PlatformSettings(_env_file=None, database_url="sqlite://", log_json=False)
    schema: dict[str, object] = create_app(settings).openapi()
    return schema


def render_schema() -> str:
    return json.dumps(build_schema(), indent=2, sort_keys=True) + "\n"


def main() -> None:
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT
    output.write_text(render_schema(), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
