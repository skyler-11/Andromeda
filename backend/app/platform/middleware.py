"""Pure ASGI middleware for request IDs and baseline security headers."""

import re
import uuid

import structlog
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.platform.constants import REQUEST_ID_HEADER
from app.platform.request_context import RequestContext, bound_request

_VALID_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

SECURITY_HEADERS: dict[str, str] = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
}


def _incoming_request_id(scope: Scope) -> str | None:
    wanted = REQUEST_ID_HEADER.lower().encode()
    for key, value in scope.get("headers", []):
        if key == wanted:
            candidate: str = value.decode("latin-1")
            # Reject unsafe values so client input cannot inject into logs or headers.
            return candidate if _VALID_REQUEST_ID.fullmatch(candidate) else None
    return None


class RequestContextMiddleware:
    """Assigns a request ID, binds it to logs and adds it plus security headers to responses."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request_id = _incoming_request_id(scope) or uuid.uuid4().hex
        # Exception handlers run outside this middleware, so they read the ID from request state.
        scope.setdefault("state", {})["request_id"] = request_id
        # Uvicorn has already resolved X-Forwarded-For from the trusted local proxy (IIS).
        client = scope.get("client")
        context = RequestContext(request_id=request_id, client_ip=client[0] if client else None)

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                add_response_headers(MutableHeaders(scope=message), request_id)
            await send(message)

        with (
            structlog.contextvars.bound_contextvars(request_id=request_id),
            bound_request(context),
        ):
            await self.app(scope, receive, send_with_headers)


def add_response_headers(headers: MutableHeaders, request_id: str | None) -> None:
    if request_id:
        headers[REQUEST_ID_HEADER] = request_id
    for name, value in SECURITY_HEADERS.items():
        headers.setdefault(name, value)
