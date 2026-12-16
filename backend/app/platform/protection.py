"""Request protection that runs before routing: size limits and the per-client API rate limit.

Pure ASGI, so oversized or excessive requests are refused before any body is read or parsed.
"""

from collections.abc import Mapping
from http import HTTPStatus

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.platform.constants import ErrorCodes, ErrorMessages
from app.platform.rate_limit import (
    SlidingWindowLimiter,
    client_key,
    normalize_ip,
    rate_limit_headers,
)
from app.platform.responses import error_payload


async def send_error(
    scope: Scope,
    receive: Receive,
    send: Send,
    status: int,
    message: str,
    error_code: str,
    headers: Mapping[str, str] | None = None,
) -> None:
    request_id = scope.get("state", {}).get("request_id")
    response = JSONResponse(
        status_code=status,
        content=error_payload(
            code=status,
            message=message,
            error_type="RequestRejected",
            title=HTTPStatus(status).phrase,
            error_code=error_code,
            request_id=request_id,
        ),
        headers=dict(headers or {}),
    )
    await response(scope, receive, send)


class RequestLimitsMiddleware:
    """413 for bodies over `max_body_bytes`, 414 for URLs over `max_url_length`.

    `body_limits` maps path prefixes to a different limit, e.g. a larger one for file uploads.
    It is read per request, so modules can add entries while the app is being composed.
    """

    def __init__(
        self,
        app: ASGIApp,
        max_body_bytes: int,
        max_url_length: int,
        body_limits: Mapping[str, int] | None = None,
    ) -> None:
        self.app = app
        self.max_body = max_body_bytes
        self.max_url = max_url_length
        self.body_limits = body_limits if body_limits is not None else {}

    def _body_limit(self, path: str) -> int:
        matches = [limit for prefix, limit in self.body_limits.items() if path.startswith(prefix)]
        return max(matches) if matches else self.max_body

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        url_length = len(scope.get("raw_path") or b"") + len(scope.get("query_string") or b"")
        if url_length > self.max_url:
            await send_error(
                scope, receive, send, 414, ErrorMessages.URL_TOO_LONG, ErrorCodes.URL_TOO_LONG
            )
            return
        max_body = self._body_limit(scope.get("path", ""))
        declared = _content_length(scope)
        if declared is not None:
            if declared > max_body:
                await self._too_large(scope, receive, send)
                return
            await self.app(scope, receive, send)
            return

        # Without a declared length (chunked), buffer up to the limit, then replay. FastAPI turns
        # errors raised while it reads the body into 400, so the check has to happen first.
        messages: list[Message] = []
        received = 0
        while True:
            message = await receive()
            messages.append(message)
            if message["type"] != "http.request":
                break
            received += len(message.get("body", b""))
            if received > max_body:
                await self._too_large(scope, receive, send)
                return
            if not message.get("more_body", False):
                break

        async def replay() -> Message:
            return messages.pop(0) if messages else await receive()

        await self.app(scope, replay, send)

    async def _too_large(self, scope: Scope, receive: Receive, send: Send) -> None:
        await send_error(
            scope,
            receive,
            send,
            413,
            ErrorMessages.BODY_TOO_LARGE,
            ErrorCodes.BODY_TOO_LARGE,
            {"Connection": "close"},
        )


def _content_length(scope: Scope) -> int | None:
    for key, value in scope.get("headers", []):
        if key == b"content-length":
            try:
                return int(value)
            except ValueError:
                return None
    return None


class RateLimitMiddleware:
    """Per-client limit on API requests. Health checks and the built frontend are exempt."""

    def __init__(self, app: ASGIApp, limiter: SlidingWindowLimiter, api_prefix: str) -> None:
        self.app = app
        self.limiter = limiter
        self.api_prefix = api_prefix.rstrip("/") + "/"
        # Only liveness is exempt: readiness touches the database, so it stays limited.
        self.exempt = (f"{api_prefix}/health/live",)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        path: str = scope.get("path", "")
        if (
            scope["type"] != "http"
            or scope.get("method") == "OPTIONS"
            or not path.startswith(self.api_prefix)
            or path.startswith(self.exempt)
        ):
            await self.app(scope, receive, send)
            return
        client = scope.get("client")
        ip = normalize_ip(client[0] if client else None)
        decision = self.limiter.hit(f"client:{client_key(ip)}")
        headers = rate_limit_headers(decision)
        if not decision.allowed:
            await send_error(
                scope,
                receive,
                send,
                429,
                ErrorMessages.RATE_LIMITED,
                ErrorCodes.RATE_LIMITED,
                headers,
            )
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                raw = list(message.get("headers", []))
                raw += [(k.lower().encode(), v.encode()) for k, v in headers.items()]
                message = {**message, "headers": raw}
            await send(message)

        await self.app(scope, receive, send_with_headers)
