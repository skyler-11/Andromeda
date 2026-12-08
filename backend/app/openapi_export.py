"""Write the OpenAPI schema used to generate frontend API types.

Usage: uv run python -m app.openapi_export [output-path]
"""

import json
import os
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from app.main import create_app
from app.modules import MODULE_CATALOG
from app.platform.settings import PlatformSettings

DEFAULT_OUTPUT = Path("openapi.json")


@contextmanager
def _contract_environment() -> Iterator[None]:
    """Placeholder values so modules with required settings can be enabled for the export."""
    values = {key: value for spec in MODULE_CATALOG for key, value in spec.contract_env.items()}
    previous = {key: os.environ.get(key) for key in values}
    os.environ.update(values)
    try:
        yield
    finally:
        for key, value in previous.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value


def build_schema() -> dict[str, object]:
    # Every catalog module is enabled so the contract covers all module APIs; deployments
    # still choose which ones run through APP_MODULES.
    settings = PlatformSettings(
        _env_file=None,
        database_url="sqlite://",
        log_json=False,
        modules=[spec.name for spec in MODULE_CATALOG],
    )
    with _contract_environment():
        schema: dict[str, object] = create_app(settings).openapi()
    return schema


def render_schema() -> str:
    return json.dumps(build_schema(), indent=2, sort_keys=True) + "\n"


def main() -> None:
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT
    output.write_text(render_schema(), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
