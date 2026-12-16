"""Observability core: redaction, traffic history, alert rules, Web Vitals, health checks, the log
follower and spreadsheet-safe exports."""

import threading
import time
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path

from app.platform.ops.alert_rules import Readings, Thresholds, evaluate
from app.platform.ops.health import HealthCheck, HealthChecks, HealthResult
from app.platform.ops.history import TrafficHistory
from app.platform.ops.log_stream import LogFollower
from app.platform.ops.runtime import PoolStatus, RuntimeSnapshot
from app.platform.ops.vitals import MAX_PAGES, OTHER_PAGE, WebVitals, page_pattern
from app.platform.redaction import REDACTED, redact_event
from app.platform.tabular import safe_cell

NOW = datetime(2030, 1, 1, 9, 0, tzinfo=UTC)
LIMITS = Thresholds(slow_request_ms=1000, memory_mb=1024, backup_interval_hours=24)


def test_redaction_scrubs_secret_keys_tokens_and_assignments() -> None:
    jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl"
    event = {
        "event": f"login failed password=hunter2 with Bearer abcdef123456 and {jwt}",
        "smtp_password": "hunter2",
        "headers": {"Authorization": "Basic Zm9vOmJhcg==", "accept": "json"},
        "request_id": "keep-me",
        "empty_token": None,
    }

    result = redact_event(None, "info", event)

    assert "hunter2" not in str(result) and "abcdef123456" not in str(result)
    assert jwt not in str(result)
    assert result["smtp_password"] == REDACTED
    assert result["headers"] == {"Authorization": REDACTED, "accept": "json"}
    assert result["request_id"] == "keep-me"
    assert result["empty_token"] is None  # nothing to hide, and "None" stays informative


def _history_with(durations_and_statuses: Sequence[tuple[float, int]]) -> TrafficHistory:
    history = TrafficHistory(apdex_threshold_ms=100, now=lambda: 6000.0)
    for duration, status in durations_and_statuses:
        history.started()
        history.finished(status, duration)
    return history


def test_signals_count_errors_percentiles_and_apdex() -> None:
    # 2 satisfied (<=100), 1 tolerating (<=400), 1 frustrated, 1 server error.
    history = _history_with([(50, 200), (90, 200), (300, 200), (900, 200), (20, 503)])

    signals = history.signals(5)

    assert (signals.requests, signals.errors, signals.error_rate) == (5, 1, 0.2)
    assert signals.apdex == round((2 + 1 / 2) / 5, 3)
    assert signals.p95_ms == 900
    assert history.in_flight == 0
    series = history.series()
    assert len(series) == 60 and series[-1].requests == 5 and series[0].requests == 0


def _runtime(
    memory_mb: float = 200, in_use: int | None = 1, capacity: int | None = 10
) -> RuntimeSnapshot:
    return RuntimeSnapshot(
        pid=1,
        python_version="3.12",
        memory_mb=memory_mb,
        memory_percent=1,
        cpu_percent=1,
        system_cpu_percent=1,
        system_memory_percent=1,
        threads=10,
        gc_collections=(0, 0, 0),
        db_pool=PoolStatus(size=capacity, in_use=in_use, overflow=0, capacity=capacity),
        worker_threads_in_use=1,
        worker_threads_limit=40,
    )


def _readings(
    history: TrafficHistory,
    runtime: RuntimeSnapshot | None = None,
    health: list[HealthResult] | None = None,
    latest_backup_at: datetime | None = NOW,
) -> Readings:
    return Readings(
        now=NOW,
        signals=history.signals(5),
        runtime=runtime or _runtime(),
        health=health or [],
        jobs=[],
        backups_available=True,
        latest_backup_at=latest_backup_at,
    )


def test_a_healthy_app_raises_nothing_and_few_requests_are_not_judged() -> None:
    # Every request failed, but five requests are too few to call it an outage.
    noisy = _history_with([(10, 500)] * 5)

    assert evaluate(_readings(_history_with([(10, 200)] * 50)), LIMITS) == []
    assert evaluate(_readings(noisy), LIMITS) == []


def test_rules_rate_severity_and_name_the_failing_dependency() -> None:
    history = _history_with([(10, 200)] * 18 + [(10, 500)] * 2)  # 10% errors
    down = HealthResult("Mail server", False, False, None, NOW, "TimeoutError")

    findings = evaluate(
        _readings(
            history,
            runtime=_runtime(memory_mb=1600, in_use=9, capacity=10),
            health=[down],
            latest_backup_at=NOW - timedelta(hours=49),
        ),
        LIMITS,
    )

    by_rule = {f.rule: f for f in findings}
    assert by_rule["error_rate"].severity == "critical"
    assert by_rule["memory"].severity == "critical"  # over 1.5 x the limit
    assert by_rule["db_pool"].severity == "warning"
    assert (by_rule["dependency"].severity, by_rule["dependency"].subject) == (
        "warning",  # optional dependency
        "Mail server",
    )
    assert "backup_stale" in by_rule


def test_vitals_use_page_patterns_p75_ratings_and_a_page_cap() -> None:
    vitals = WebVitals()
    for value in (1000, 2000, 3000, 5000):
        vitals.record("/requests/42?tab=x", "LCP", value)
    for index in range(MAX_PAGES + 5):
        vitals.record(f"/page-{index}", "CLS", 0.01)

    lcp = next(s for s in vitals.summary() if s.name == "LCP")

    assert page_pattern("/users/7/sessions/0123abcd-0000-0000-0000-000000000000") == (
        "/users/:id/sessions/:id"
    )
    assert (lcp.page, lcp.count, lcp.p75, lcp.rating) == (
        "/requests/:id",
        4,
        3000,
        "needs-improvement",
    )
    pages = {s.page for s in vitals.summary()}
    assert len(pages) == MAX_PAGES + 1 and OTHER_PAGE in pages  # the rest share one bucket


def test_health_checks_time_out_without_waiting_and_respect_their_interval() -> None:
    release = threading.Event()
    calls: list[str] = []

    def hang() -> None:
        release.wait(5)

    def fail() -> None:
        calls.append("fail")
        raise ConnectionRefusedError

    checks = HealthChecks()
    checks.add(HealthCheck("Slow", hang, timeout_seconds=0.2))
    checks.add(HealthCheck("Database", fail, critical=True, interval_seconds=3600))
    try:
        started = time.monotonic()
        results = {r.name: r for r in checks.run_due()}
        elapsed = time.monotonic() - started
        checks.run_due()  # not due again within the interval
    finally:
        release.set()
        checks.close()

    assert elapsed < 2
    assert (results["Slow"].up, results["Slow"].error) == (False, "Timeout")
    assert results["Database"].error == "ConnectionRefusedError"
    assert [r.name for r in checks.results()][0] == "Database"  # critical first
    assert calls == ["fail"]


def test_the_log_follower_reads_appended_lines_and_survives_rotation(tmp_path: Path) -> None:
    log = tmp_path / "app.log"
    log.write_text("old line\n", encoding="utf-8")
    follower = LogFollower(log)

    with log.open("a", encoding="utf-8") as handle:
        handle.write("first\nsecond, half")
    assert follower.read() == ["first"]  # the unfinished line waits for its end
    with log.open("a", encoding="utf-8") as handle:
        handle.write(" done\n")
    assert follower.read() == ["second, half done"]

    log.rename(tmp_path / "app.log.1")
    log.write_text("after rotation\n", encoding="utf-8")
    assert follower.read() == ["after rotation"]


def test_spreadsheet_formulas_are_neutralised() -> None:
    assert safe_cell('=HYPERLINK("http://x")') == '\'=HYPERLINK("http://x")'
    assert safe_cell("-1+2") == "'-1+2"
    assert safe_cell("@SUM(A1)") == "'@SUM(A1)"
    # Spreadsheet programs skip leading blanks before reading a formula; `|` starts DDE.
    assert safe_cell("  =1+1") == "'  =1+1"
    assert safe_cell("\n@SUM(A1)") == "'\n@SUM(A1)"
    assert safe_cell("|cmd") == "'|cmd"
    assert safe_cell("\tplain") == "'\tplain"
    assert safe_cell("  plain") == "  plain"
    assert safe_cell("plain") == "plain"
    assert safe_cell(-5) == -5  # real numbers stay numbers
    assert safe_cell(NOW) == NOW.isoformat()
