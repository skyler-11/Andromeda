"""Live server log over Server-Sent Events.

The stream follows the active log file. It sends a comment every few seconds so proxies keep the
connection open, and ends after a few minutes; the browser reconnects, which re-checks the
session. Behind IIS ARR, responses are buffered unless `responseBufferLimit` is 0 for this path
(see deploy/server/README.txt); the frontend falls back to polling when no frame arrives.
"""

import asyncio
import json
import time
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.service import Principal
from app.platform.errors import AppError
from app.platform.logging import log_file_path
from app.platform.ops.constants import OpsErrorCodes, OpsErrorMessages
from app.platform.ops.logs import LEVELS, LevelName, level_rank, parse_line
from app.platform.responses import ErrorEnvelope

router = APIRouter(tags=["system"])

POLL_SECONDS = 1.0
HEARTBEAT_SECONDS = 15.0
LIFETIME_SECONDS = 300.0
# Bytes read per poll; a burst larger than this is sent over the next polls.
CHUNK_BYTES = 256 * 1024
RECONNECT_MS = 3000
_RESPONSES: dict[int | str, dict[str, Any]] = {
    200: {"content": {"text/event-stream": {}}},
    **{code: {"model": ErrorEnvelope} for code in (401, 403, 404)},
}


class LogFollower:
    """Reads lines appended to a file since the last call, across size-based rotation."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.identity, self.offset = self._stat()
        self.partial = b""

    def _stat(self) -> tuple[tuple[int, int] | None, int]:
        try:
            info = self.path.stat()
        except FileNotFoundError:
            return None, 0
        return (info.st_dev, info.st_ino), info.st_size

    def read(self) -> list[str]:
        identity, size = self._stat()
        if identity is None:
            return []
        if identity != self.identity or size < self.offset:
            # Rotated: the active name now points at a new, shorter file.
            self.identity, self.offset, self.partial = identity, 0, b""
        if size == self.offset:
            return []
        try:
            with self.path.open("rb") as handle:
                handle.seek(self.offset)
                data = handle.read(min(size - self.offset, CHUNK_BYTES))
        except FileNotFoundError:
            return []
        self.offset += len(data)
        lines = (self.partial + data).split(b"\n")
        self.partial = lines.pop()
        # The file handler writes CRLF on Windows.
        return [
            line.rstrip(b"\r").decode("utf-8", errors="replace") for line in lines if line.strip()
        ]


def _frame(event: str, data: str) -> str:
    return f"event: {event}\ndata: {data}\n\n"


async def log_events(request: Request, path: Path, level: str) -> AsyncIterator[str]:
    minimum = LEVELS.index(level)
    follower = await asyncio.to_thread(LogFollower, path)
    started = last_sent = time.monotonic()
    yield f"retry: {RECONNECT_MS}\n" + _frame("ready", "{}")
    while time.monotonic() - started < LIFETIME_SECONDS:
        if await request.is_disconnected():
            return
        for line in await asyncio.to_thread(follower.read):
            entry = parse_line(line)
            if entry is not None and level_rank(entry.level) >= minimum:
                yield _frame("log", entry.model_dump_json(by_alias=True))
                last_sent = time.monotonic()
        if time.monotonic() - last_sent >= HEARTBEAT_SECONDS:
            yield ": keep-alive\n\n"
            last_sent = time.monotonic()
        await asyncio.sleep(POLL_SECONDS)
    yield _frame("end", json.dumps({"reason": "lifetime"}))


@router.get(
    "/admin/logs/stream",
    response_class=StreamingResponse,
    responses=_RESPONSES,
)
async def stream_logs(
    request: Request,
    _: Annotated[Principal, Depends(require_role(Role.SUPER_ADMIN))],
    level: LevelName = "info",
) -> StreamingResponse:
    path = log_file_path(request.app.state.settings)
    if path is None:
        raise AppError(404, OpsErrorMessages.LOGS_UNAVAILABLE, OpsErrorCodes.LOGS_UNAVAILABLE)
    return StreamingResponse(
        log_events(request, path, level),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
