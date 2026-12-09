"""In-process request timing per route template, plus a short list of recent server errors.

Kept in memory for the single Uvicorn worker; numbers reset on restart. Route templates such as
`/api/v1/admin/users/{user_id}` are recorded, never raw paths, so IDs and personal data stay out.
"""

import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.platform.database import utcnow
from app.platform.logging import get_logger
from app.platform.ops.constants import OpsLogEvents
from app.platform.ops.history import TrafficHistory

RESPONSE_TIME_HEADER = "X-Response-Time"
# request.state key holding the signed-in user's ID, for the access log line.
USER_ID_STATE = "user_id"
UNMATCHED_ROUTE = "(unmatched)"
OTHER_ROUTES = "(other routes)"
SAMPLES_PER_ROUTE = 1000
# Far above any real app's route count; a safety net, not a working limit.
MAX_ROUTE_KEYS = 500
RECENT_ERRORS = 50
_KNOWN_METHODS = frozenset({"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"})
# Under the API prefix; left out of the golden signals (see MetricsMiddleware).
UNWATCHED_PATHS = (
    "/admin/system",
    "/admin/metrics",
    "/admin/logs",
    "/admin/alerts",
    "/client-errors",
    "/client-metrics",
    "/health/",
)
# Open for minutes by design: their duration says nothing about speed, so they are left out of
# the route timings and slow-request warnings too.
STREAM_PATHS = ("/admin/logs/stream",)


@dataclass(frozen=True)
class RouteStats:
    method: str
    route: str
    count: int
    server_errors: int
    p50_ms: float
    p95_ms: float
    p99_ms: float
    max_ms: float


@dataclass(frozen=True)
class ErrorRecord:
    at: datetime
    request_id: str | None
    method: str
    route: str
    error: str


def _percentile(ordered: list[float], fraction: float) -> float:
    index = min(len(ordered) - 1, max(0, round(fraction * (len(ordered) - 1))))
    return round(ordered[index], 1)


def route_of(scope: Scope) -> str:
    """The matched route's template with its router prefix, e.g. /api/v1/users/{user_id}.

    Included routers are nested in this FastAPI version, so a route knows only its own part.
    The prefix is taken from the fixed prefixes the app registered, never from raw path text,
    so IDs and personal data cannot reach the metrics.
    """
    route = scope.get("route")
    template = getattr(route, "path", None)
    if not isinstance(template, str) or not template:
        return UNMATCHED_ROUTE
    pattern = getattr(route, "path_regex", None)
    path: str = scope.get("path", "")
    app = scope.get("app")
    prefixes: tuple[str, ...] = getattr(getattr(app, "state", None), "route_prefixes", ())
    if pattern is not None and not pattern.match(path):
        for prefix in sorted(prefixes, key=len, reverse=True):
            if path.startswith(prefix) and pattern.match(path[len(prefix) :]):
                return f"{prefix}{template}"
    return template


class RequestMetrics:
    def __init__(self, clock: Callable[[], datetime] = utcnow) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._samples: dict[tuple[str, str], deque[float]] = {}
        self._counts: dict[tuple[str, str], list[int]] = {}
        self._errors: deque[ErrorRecord] = deque(maxlen=RECENT_ERRORS)

    def record(self, method: str, route: str, status: int, duration_ms: float) -> None:
        # Arbitrary client-sent methods must not create unbounded keys.
        key = (method if method in _KNOWN_METHODS else "OTHER", route)
        with self._lock:
            if key not in self._samples and len(self._samples) >= MAX_ROUTE_KEYS:
                key = ("OTHER", OTHER_ROUTES)
            samples = self._samples.setdefault(key, deque(maxlen=SAMPLES_PER_ROUTE))
            samples.append(duration_ms)
            counts = self._counts.setdefault(key, [0, 0])
            counts[0] += 1
            if status >= 500:
                counts[1] += 1

    def record_error(self, request_id: str | None, method: str, route: str, error: str) -> None:
        with self._lock:
            self._errors.appendleft(ErrorRecord(self._clock(), request_id, method, route, error))

    def routes(self) -> list[RouteStats]:
        """Busiest routes first. Percentiles cover the latest samples of each route."""
        with self._lock:
            copied = {key: (sorted(s), list(self._counts[key])) for key, s in self._samples.items()}
        stats = [
            RouteStats(
                method=method,
                route=route,
                count=counts[0],
                server_errors=counts[1],
                p50_ms=_percentile(ordered, 0.50),
                p95_ms=_percentile(ordered, 0.95),
                p99_ms=_percentile(ordered, 0.99),
                max_ms=round(ordered[-1], 1),
            )
            for (method, route), (ordered, counts) in copied.items()
        ]
        return sorted(stats, key=lambda item: (-item.count, item.route, item.method))

    def recent_errors(self) -> list[ErrorRecord]:
        with self._lock:
            return list(self._errors)


class MetricsMiddleware:
    """Adds X-Response-Time, logs each API request and slow requests, and records timings."""

    def __init__(
        self,
        app: ASGIApp,
        metrics: RequestMetrics,
        api_prefix: str,
        slow_request_ms: int,
        access_log: bool = True,
        history: TrafficHistory | None = None,
    ) -> None:
        self.app = app
        self.metrics = metrics
        self.api_prefix = api_prefix
        self.slow_request_ms = slow_request_ms
        self.access_log = access_log
        self.history = history
        # Monitoring pages poll often and streams stay open; leaving them out of the golden
        # signals keeps watching the app from changing what is watched.
        self.unwatched = tuple(f"{api_prefix}{path}" for path in UNWATCHED_PATHS)
        self.streams = tuple(f"{api_prefix}{path}" for path in STREAM_PATHS)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = time.perf_counter()
        status = 500
        path: str = scope.get("path", "")
        watched = (
            self.history is not None
            and path.startswith(self.api_prefix)
            and not path.startswith(self.unwatched)
        )
        if watched and self.history is not None:
            self.history.started()

        async def timed_send(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                elapsed = (time.perf_counter() - started) * 1000
                MutableHeaders(scope=message)[RESPONSE_TIME_HEADER] = f"{elapsed:.1f}ms"
            await send(message)

        try:
            await self.app(scope, receive, timed_send)
        finally:
            duration_ms = (time.perf_counter() - started) * 1000
            if watched and self.history is not None:
                self.history.finished(status, duration_ms)
            self._finish(scope, status, duration_ms)

    def _finish(self, scope: Scope, status: int, duration_ms: float) -> None:
        route = route_of(scope)
        method: Any = scope.get("method", "")
        path: str = scope.get("path", "")
        is_api = path.startswith(self.api_prefix)
        stream = path.startswith(self.streams)
        if is_api and not stream:
            self.metrics.record(method, route, status, duration_ms)
        slow = duration_ms >= self.slow_request_ms and not stream
        if not (slow or (is_api and self.access_log)):
            return
        # The route template, not the URL: no IDs or query strings (which may hold search terms).
        fields: dict[str, Any] = {
            "method": method,
            "route": route,
            "status": status,
            "duration_ms": round(duration_ms, 1),
        }
        # Set by the auth dependencies; the request ID is already bound to the log context.
        user_id = scope.get("state", {}).get(USER_ID_STATE)
        if user_id is not None:
            fields["user_id"] = user_id
        log = get_logger()
        if slow:
            log.warning(OpsLogEvents.SLOW_REQUEST, **fields)
        elif status >= 500:
            log.error(OpsLogEvents.HTTP_REQUEST, **fields)
        else:
            log.info(OpsLogEvents.HTTP_REQUEST, **fields)
