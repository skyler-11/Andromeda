"""Client addresses and the in-memory sliding-window rate limiter.

State lives in this process, which matches the template's single Uvicorn worker. Memory is
bounded: the least recently seen keys are dropped first.
"""

import ipaddress
import math
import re
import threading
import time
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass

MAX_KEYS = 10_000
EVICTION_SCAN = 64
_IPV4_WITH_PORT = re.compile(r"^(\d{1,3}(?:\.\d{1,3}){3}):\d+$")


def normalize_ip(raw: str | None) -> str:
    """The client address without a port. IIS ARR can forward `X-Forwarded-For` as ip:port."""
    if not raw:
        return "unknown"
    value = raw.strip()
    match = _IPV4_WITH_PORT.fullmatch(value)
    if match:
        value = match.group(1)
    if value.startswith("[") and "]" in value:
        value = value[1 : value.index("]")]
    try:
        return str(ipaddress.ip_address(value))
    except ValueError:
        return value[:64]


def ip_or_none(value: str) -> str | None:
    """The address if `value` is a real IP address; proxies and test clients can send others."""
    try:
        return str(ipaddress.ip_address(value))
    except ValueError:
        return None


def network_of(ip: str) -> str:
    """The client's network: /24 for IPv4 and /64 for IPv6, so one office counts as one place."""
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return ip[:64]
    prefix = 24 if address.version == 4 else 64
    return str(ipaddress.ip_network(f"{address}/{prefix}", strict=False))


def client_key(ip: str) -> str:
    """Rate-limit identity: the IPv4 address, or the IPv6 /64 a single host can rotate within."""
    try:
        version = ipaddress.ip_address(ip).version
    except ValueError:
        return ip[:64]
    return ip if version == 4 else network_of(ip)


@dataclass(frozen=True)
class Decision:
    allowed: bool
    limit: int
    remaining: int
    reset_seconds: int


@dataclass
class _Window:
    start: float
    current: int
    previous: int


class SlidingWindowLimiter:
    """Approximate sliding window: the previous window's count is weighted by its overlap."""

    def __init__(
        self,
        limit: int,
        window_seconds: float = 60.0,
        max_keys: int = MAX_KEYS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.limit = limit
        self.window = window_seconds
        self.max_keys = max_keys
        self.clock = clock
        self._windows: OrderedDict[str, _Window] = OrderedDict()
        self._lock = threading.Lock()

    def hit(self, key: str) -> Decision:
        now = self.clock()
        with self._lock:
            entry = self._windows.get(key)
            if entry is None:
                entry = _Window(start=now, current=0, previous=0)
                self._windows[key] = entry
                if len(self._windows) > self.max_keys:
                    self._evict(now)
            else:
                self._windows.move_to_end(key)
            elapsed = now - entry.start
            if elapsed >= 2 * self.window:
                entry.start, entry.current, entry.previous = now, 0, 0
            elif elapsed >= self.window:
                entry.start, entry.previous, entry.current = (
                    entry.start + self.window,
                    entry.current,
                    0,
                )
            overlap = 1 - (now - entry.start) / self.window
            used = entry.previous * overlap + entry.current
            reset = max(1, math.ceil(entry.start + self.window - now))
            if used + 1 > self.limit:
                return Decision(False, self.limit, 0, reset)
            entry.current += 1
            remaining = max(0, math.floor(self.limit - used - 1))
            return Decision(True, self.limit, remaining, reset)

    def _evict(self, now: float) -> None:
        """Drop the least recently seen key that is not at its limit.

        Otherwise flooding the table with new keys could evict, and so reset, a blocked client.
        Only the oldest few are examined; if all of them are blocked, the oldest goes.
        """
        for key in list(self._windows)[:EVICTION_SCAN]:
            window = self._windows[key]
            overlap = max(0.0, 1 - (now - window.start) / self.window)
            if window.previous * overlap + window.current < self.limit:
                del self._windows[key]
                return
        self._windows.popitem(last=False)

    def reset(self) -> None:
        with self._lock:
            self._windows.clear()


def rate_limit_headers(decision: Decision) -> dict[str, str]:
    headers = {
        "RateLimit-Limit": str(decision.limit),
        "RateLimit-Remaining": str(decision.remaining),
        "RateLimit-Reset": str(decision.reset_seconds),
    }
    if not decision.allowed:
        headers["Retry-After"] = str(decision.reset_seconds)
    return headers
