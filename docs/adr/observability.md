# Observability (make-it-adoptable phase)

- Status: Accepted
- Date: 2026-12-09

## Context

CATHERINE's monitoring (golden signals, Apdex, runtime and pool metrics, dependency checks,
alerts with email, Web Vitals, log export and retention, a live log view) was the feature the
user most wanted to adopt. DIANA's production lessons add constraints: monitoring traffic must
not distort what it measures, IIS ARR buffers streamed responses, and a slow dependency must not
starve request threads. As before, the concepts were reimplemented for FastAPI and Andromeda's
single-worker Windows/IIS deployment; no code was copied. The user chose all parts, including the
live stream.

## Decisions

- **In-memory signals, one hour, per minute.**
  - **What:** `TrafficHistory` keeps 60 per-minute buckets (count, 5xx, durations, Apdex counts)
    and runtime samples.
  - **Why:** the deployment is a single worker; anything longer-term belongs in an external
    monitoring system. It resets on restart.
  - **Excluded traffic:** monitoring endpoints, health probes and browser telemetry are not
    counted (`UNWATCHED_PATHS`), so an open System Health page does not improve the numbers.
- **Apdex alongside percentiles.** One number (`APP_APDEX_THRESHOLD_MS`, 500 ms) that a
  non-specialist can read; percentiles stay for diagnosis.
- **Dependency checks in a bulkhead.**
  - **What:** checks run in their own two-thread pool with a timeout and a per-check interval.
    The monitor job runs them; pages only read cached results.
  - **Why:** an unreachable mail relay must not hold request threads or slow System Health.
  - **Extending:** modules and features add checks with `Registrar.add_health_check`. The email
    module's check connects and says hello but never signs in, so it cannot lock the account.
- **Few, conservative alert rules, stored in the database.**
  - **What:** error rate, p95 latency, Apdex, memory, connection pool, dependencies, failing jobs
    and stale backups. Rate rules need 20 requests in 5 minutes.
  - **Lifecycle:** one open alert per rule and subject, resolved automatically; email on open,
    escalation and resolve only, through the email module's outbox (so it is retried and
    audited like other mail). Acknowledging is audited.
  - **Why stored:** alerts survive restarts and give a history; signals do not need to.
- **Redaction as a safety net, not a licence.** A structlog processor scrubs secret-like keys,
  bearer/basic credentials, JWTs, `password=` assignments and cookie headers, before rendering and
  again after tracebacks are formatted. Request bodies are never logged (CATHERINE logs them; we
  do not).
- **Exports are spreadsheet-safe.** Log and audit exports neutralise formula-like cells, because
  usernames and log messages come from users. Excel exports use openpyxl's write-only mode and
  are capped at 100,000 rows.
- **Retention needs a typed confirmation and is audited.** Purges require `confirm: "DELETE"`,
  never touch the active log file, and the audit purge records itself in the same transaction.
  CATHERINE's silent database-to-file audit fallback was not adopted: a lost audit write fails
  the change instead.
- **Live log as Server-Sent Events, with a polling fallback.**
  - **Why SSE:** one-way, plain HTTP, sent with the session cookie; no WebSocket support needed
    in IIS.
  - **Limits:** a 15-second keep-alive, and a 5-minute lifetime after which the browser
    reconnects (re-checking the session). Long streams can delay a graceful shutdown by up to its
    30-second limit.
  - **IIS:** ARR buffers responses unless its response buffer threshold is 0, a server-wide
    setting (`deploy/server/README.txt`). The frontend falls back to polling when no `ready`
    frame arrives.
- **Web Vitals per route pattern.** Browsers report LCP, INP, CLS, FCP and TTFB. Pages are
  normalised (`/requests/:id`) and capped at 200 so IDs and unbounded paths never enter memory.

## Consequences

- Multi-worker deployments see per-worker signals; an external system (Prometheus, Application
  Insights) would be needed there.
- New settings: `APP_APDEX_THRESHOLD_MS`, `APP_MONITOR_INTERVAL_SECONDS`, `APP_ALERT_EMAILS`,
  `APP_ALERT_MEMORY_MB`; new table `ops_alerts`; new dependencies `psutil` and `openpyxl`.
- The live stream is unverified behind IIS until tested on a server.
