"""Pure ASGI middleware for request IDs and baseline security headers."""

import re
import uuid

import structlog
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.platform.constants import REQUEST_ID_HEADER
from app.platform.rate_limit import normalize_ip
from app.platform.request_context import RequestContext, bound_request

_VALID_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

SECURITY_HEADERS: dict[str, str] = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    # The built frontend needs no inline scripts, external hosts or eval. React applies dynamic
    # styles through the DOM, which CSP does not restrict, so inline styles stay blocked too.
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
        "font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; "
        "form-action 'self'; frame-ancestors 'none'"
    ),
}
HSTS_HEADER = ("Strict-Transport-Security", "max-age=31536000")
CSP_HEADER = "Content-Security-Policy"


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

    def __init__(
        self, app: ASGIApp, hsts: bool = False, csp_exempt_paths: tuple[str, ...] = ()
    ) -> None:
        self.app = app
        # Browsers ignore HSTS over plain HTTP, so it is safe to send whenever enabled.
        self.hsts = hsts
        # The development-only API docs page loads its scripts from a CDN.
        self.csp_exempt_paths = csp_exempt_paths

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request_id = _incoming_request_id(scope) or uuid.uuid4().hex
        # Exception handlers run outside this middleware, so they read the ID from request state.
        scope.setdefault("state", {})["request_id"] = request_id
        # Uvicorn has already resolved X-Forwarded-For from the trusted local proxy (IIS).
        client = scope.get("client")
        context = RequestContext(
            request_id=request_id, client_ip=normalize_ip(client[0]) if client else None
        )
        skip_csp = scope.get("path", "").startswith(self.csp_exempt_paths)

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                add_response_headers(headers, request_id)
                if skip_csp:
                    del headers[CSP_HEADER]
                if self.hsts:
                    headers.setdefault(*HSTS_HEADER)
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
