"""Optional hosting of the built frontend by the API process (`APP_STATIC_DIR`).

API paths never fall back to the SPA; existing files are served directly and other paths
return index.html for client routing. IIS can proxy both frontend and API requests here.
"""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from starlette.exceptions import HTTPException

from app.platform.constants import SpaErrors

_HASHED_ASSET_CACHE = "public, max-age=31536000, immutable"
_REVALIDATE_CACHE = "no-cache"
_ASSETS_DIR = "assets"


def mount_spa(app: FastAPI, directory: Path, api_prefix: str) -> None:
    """Register a catch-all GET route; call after every API router is registered."""
    root = directory.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise RuntimeError(SpaErrors.MISSING_INDEX.format(path=root))
    api_segment = api_prefix.strip("/").split("/")[0]

    def _resolve_file(path: str) -> Path | None:
        # Dot-prefixed segments are never served, so configuration files cannot leak.
        if not path or any(part.startswith(".") for part in Path(path).parts):
            return None
        try:
            candidate = (root / path).resolve()
            if candidate.is_relative_to(root) and candidate.is_file():
                return candidate
        except (OSError, ValueError):
            pass
        return None

    @app.get("/{path:path}", include_in_schema=False)
    def serve_spa(path: str) -> FileResponse:
        first_segment = path.split("/", 1)[0]
        if first_segment == api_segment:
            raise HTTPException(status_code=404)
        file = _resolve_file(path)
        if file is not None:
            is_hashed_asset = file.parent == root / _ASSETS_DIR
            cache = _HASHED_ASSET_CACHE if is_hashed_asset else _REVALIDATE_CACHE
            return FileResponse(file, headers={"Cache-Control": cache})
        # A missing hashed asset is a stale or broken build, not a client route.
        if first_segment == _ASSETS_DIR:
            raise HTTPException(status_code=404)
        return FileResponse(index, headers={"Cache-Control": _REVALIDATE_CACHE})
