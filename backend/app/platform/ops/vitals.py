"""Web Vitals reported by browsers: how fast pages feel to real users, per page and measure.

Browsers send Largest Contentful Paint, Interaction to Next Paint, Cumulative Layout Shift,
First Contentful Paint and Time to First Byte. The 75th percentile of the latest values is what
Google's thresholds rate. Pages are route patterns (`/requests/:id`), never raw paths; the
number of pages kept is bounded.
"""

import re
import threading
from collections import deque
from dataclasses import dataclass
from typing import Literal

VitalName = Literal["LCP", "INP", "CLS", "FCP", "TTFB"]
SAMPLES = 500
MAX_PAGES = 200
OTHER_PAGE = "(other pages)"
# Good / needs-improvement limits (web.dev); above the second is "poor".
LIMITS: dict[str, tuple[float, float]] = {
    "LCP": (2500, 4000),
    "INP": (200, 500),
    "CLS": (0.1, 0.25),
    "FCP": (1800, 3000),
    "TTFB": (800, 1800),
}
_ID_SEGMENT = re.compile(r"/(\d+|[0-9a-f]{8,}|[0-9a-f-]{36})(?=/|$)", re.IGNORECASE)


@dataclass(frozen=True)
class VitalStats:
    page: str
    name: str
    count: int
    p75: float
    rating: Literal["good", "needs-improvement", "poor"]


def page_pattern(path: str) -> str:
    """The page without query, fragment or ID-like segments: /requests/42 becomes /requests/:id."""
    path = path.split("?", 1)[0].split("#", 1)[0][:200] or "/"
    return _ID_SEGMENT.sub("/:id", path)


def rate(name: str, value: float) -> Literal["good", "needs-improvement", "poor"]:
    good, poor = LIMITS[name]
    if value <= good:
        return "good"
    return "needs-improvement" if value <= poor else "poor"


class WebVitals:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._values: dict[tuple[str, str], deque[float]] = {}

    def record(self, page: str, name: str, value: float) -> None:
        key = (page_pattern(page), name)
        with self._lock:
            pages = {p for p, _ in self._values}
            if key[0] not in pages and len(pages) >= MAX_PAGES:
                key = (OTHER_PAGE, name)
            self._values.setdefault(key, deque(maxlen=SAMPLES)).append(value)

    def summary(self) -> list[VitalStats]:
        with self._lock:
            copied = {key: sorted(values) for key, values in self._values.items()}
        stats = []
        for (page, name), ordered in copied.items():
            index = min(len(ordered) - 1, max(0, round(0.75 * (len(ordered) - 1))))
            p75 = round(ordered[index], 3 if name == "CLS" else 0)
            stats.append(VitalStats(page, name, len(ordered), p75, rate(name, p75)))
        return sorted(stats, key=lambda s: (s.page, s.name))
