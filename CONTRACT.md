# Andromeda API contract

Shared conventions every endpoint follows. Endpoint details live in the generated OpenAPI schema
([backend/openapi.json](backend/openapi.json)); the frontend's types are generated from it.
Owners: `architect` and `backend-developer`.

Status: **pre-alpha**. Sections marked *planned* are intended but not yet implemented.

## 1. Base path and versioning

- All JSON endpoints live under `/api/v1`. Interactive docs: `/api/v1/docs` (disabled in
  production). Schema: `/api/v1/openapi.json`.
- Additive changes (new endpoints, new optional fields) stay in `v1`. Removing or renaming a field,
  or changing its meaning, is breaking and needs an ADR and a migration path.

## 2. JSON casing

Python uses `snake_case`; JSON on the wire uses `camelCase` (`shortName`, `errorCode`,
`requestId`). API schemas inherit `ApiModel`, which applies this automatically.

## 3. Success envelope

```json
{ "status": "success", "code": 200, "message": "Application metadata", "data": { } }
```

`code` mirrors the HTTP status. `data` is typed per endpoint. Binary downloads are the only
exception and must be documented on the endpoint.

## 4. Error envelope

```json
{
  "status": "error",
  "code": 422,
  "message": "The request is invalid",
  "error": {
    "type": "ValidationError",
    "title": "Unprocessable Content",
    "errorCode": "VALIDATION_FAILED",
    "details": [{ "loc": ["query", "value"], "msg": "...", "type": "int_parsing" }]
  },
  "requestId": "4f1c..."
}
```

- `code` is **always** the numeric HTTP status. The frontend branches on `error.errorCode`, a
  stable machine string. (Deliberate divergence from DIANA, where `code` was sometimes a string.)
- Messages are safe for users: no stack traces, SQL, internal details or echoed input values.
- Validation `details` never include the submitted value.
- A `details[].type` of `control_characters` means that field (`loc`'s last item) contained line
  breaks, tabs or other control characters; user names, display names and emails refuse them.
- Unhandled errors return 500 with a generic message; details go to the server log with the
  request ID.

Platform error codes: `VALIDATION_FAILED`, `HTTP_ERROR`, `INTERNAL_ERROR`, `NOT_READY`, plus the
authentication codes in §7. Modules and features define their own codes in their constants modules.

## 5. Request IDs and headers

- Every response carries `X-Request-ID`. A client-supplied value matching `[A-Za-z0-9._-]{1,64}` is
  reused; anything else is replaced with a generated ID. Error bodies repeat it as `requestId`.
- Every response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer` and `Cross-Origin-Opener-Policy: same-origin`.
- Every response carries a strict `Content-Security-Policy`:
  - `default-src 'self'`, `script-src 'self'` and `style-src 'self'`, with no inline or eval;
  - `img-src 'self' data:`, `font-src 'self'` and `connect-src 'self'`;
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` and `frame-ancestors 'none'`.

  Frontend code must not need inline `<script>`/`<style>` elements, `style` attributes in HTML, or
  external hosts. The development-only API docs page is exempt.
- Production adds `Strict-Transport-Security: max-age=31536000`.
- Every response carries `X-Response-Time` (for example `12.3ms`, time until the response
  headers). Requests slower than `APP_SLOW_REQUEST_MS` (1000) are logged as `slow_request`.

## 6. Platform endpoints

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/v1/health/live` | public | Process is running |
| `GET /api/v1/health/ready` | public | Dependencies (database) reachable; 503 `NOT_READY` otherwise |
| `GET /api/v1/meta` | public | App name, short name, app `version`, template `platformVersion`, enabled module names, the CSRF cookie and header names (`auth`), `passwordLinks` (emailed set-password links available) and `maintenance` (`{enabled, message, since}`) |
| `GET /api/v1/dashboard` | signed in (password changed) | Home page stat cards for this user: `data.cards` |
| `GET /api/v1/admin/system` | `SUPER_ADMIN` | System Health: app, database, modules, maintenance, background jobs, route timings, recent errors, latest backup (§6.1) |
| `PUT /api/v1/admin/maintenance` | `SUPER_ADMIN` + CSRF | `{enabled, message?}`; switches maintenance mode (§6.2) |
| `GET /api/v1/admin/backups` | `SUPER_ADMIN` | `{available, intervalHours, keep, items}`; backups newest first (§6.3) |
| `POST /api/v1/admin/backups` | `SUPER_ADMIN` + CSRF | Back up the SQLite database now; 201 with the backup, 409 `BACKUP_UNAVAILABLE` otherwise |
| `GET /api/v1/admin/logs` | `SUPER_ADMIN` | The end of the server log file, newest first (§6.4) |
| `GET /api/v1/admin/logs/files` | `SUPER_ADMIN` | `{available, files}`: the active and rotated log files, newest first (§6.4) |
| `GET /api/v1/admin/logs/export` | `SUPER_ADMIN` | Download matching log lines as CSV or JSON Lines; audited (§6.4) |
| `POST /api/v1/admin/logs/purge` | `SUPER_ADMIN` + CSRF | `{before, confirm: "DELETE"}`; deletes rotated files last written before `before`; audited (§6.4) |
| `GET /api/v1/admin/logs/stream` | `SUPER_ADMIN` | Live server log as Server-Sent Events (§6.4) |
| `POST /api/v1/client-errors` | public, rate limited | A browser error report, written to the server log; 202 (§6.4) |
| `GET /api/v1/admin/metrics` | `SUPER_ADMIN` | Golden signals, traffic and runtime history, dependency health, Web Vitals (§6.5) |
| `POST /api/v1/admin/metrics/health-checks` | `SUPER_ADMIN` + CSRF, rate limited | Check every dependency now; returns the results (§6.5) |
| `GET /api/v1/admin/alerts` | `SUPER_ADMIN` | Alerts, paginated; `status=open` (default) or `all` (§6.5) |
| `POST /api/v1/admin/alerts/{id}/acknowledge` | `SUPER_ADMIN` + CSRF | Mark an alert as being handled; audited; 404 `ALERT_NOT_FOUND` (§6.5) |
| `POST /api/v1/client-metrics` | public, rate limited | `{items: [{name, value, page}]}` Web Vitals from the browser; 202 (§6.6) |

The frontend composes navigation and routes from `meta.modules`. Hiding UI is convenience only:
a disabled module registers no backend routes.

Each dashboard card has `key` (stable; the frontend may pick an icon by it), `label`, `value`
(integer), `tone` (`neutral`, `info`, `success`, `warning`, `danger`), and optional
`description` and `href` (a frontend route). Cards are already filtered by role.
- **Platform cards, for `ADMIN` and above:** `accounts`, `active_sessions`, `locked_accounts` and
  `password_change_pending`. For `ADMIN` they count only `USER` accounts, the same scope as the
  user list.
- **Module cards:** enabled modules add their own: `failed_sign_ins_24h` (audit) and
  `email_failed` (email).
- **Other users:** a `USER` currently gets an empty list.
- **Extending:** app features add cards with `Registrar.add_dashboard_cards`.

### 6.1 System Health

`GET /admin/system` returns:
- `app`: `name`, `version`, `platformVersion`, `environment`, `pythonVersion`, `startedAt`,
  `uptimeSeconds`.
- `database`: `dialect`, `up`, `latencyMs` (one `SELECT 1`; null when down).
- `modules` and `maintenance` (as in `/meta`, plus `changedBy`).
- `jobs`: one entry per background job (`cleanup`, `monitor` (§6.5), `database_backup` when backups are available,
  and module jobs such as `audit_retention` and `email_delivery`) with `intervalSeconds`,
  `running`, `runs`, `failures`, `lastStartedAt`, `lastSuccessAt`, `lastFailureAt` and
  `lastError` (the exception type only).
- `routes`: API timings since the last restart, busiest first: `method`, `route` (the template,
  never raw IDs), `count`, `serverErrors`, `p50Ms`, `p95Ms`, `p99Ms`, `maxMs`. Percentiles cover
  each route's latest 1,000 requests.
- `recentErrors`: up to 50 unhandled errors since the restart, newest first: `at`, `requestId`
  (search the server log for it), `method`, `route`, `error` (the exception type only).
- `backupsAvailable` and `latestBackup`.

Timings, errors and job status are kept in memory per process and reset on restart.

### 6.2 Maintenance mode

While `maintenance.enabled` is true:
- `ADMIN` and `SUPER_ADMIN` use the app normally.
- Everyone else gets 503 `MAINTENANCE` (the message is the administrator's text, or a default)
  from every route that needs a signed-in user, from sign-in after a correct password (no
  session is created) and from the password-link endpoints.
- `/meta`, `/health/*`, `/auth/me`, `/auth/refresh`, `/auth/logout` and `/auth/password` still
  work, so the frontend can show who is waiting and a maintenance page.
- Set-password links are closed to everyone, administrators included, because the link does not
  say who will use it. Finish new administrator accounts after maintenance.
- A correct sign-in refused this way is audited as a failed `auth.login` with reason
  `maintenance`.

The setting is stored in the database (`app_state`) and survives restarts. The message is at most
500 characters; line breaks are allowed, other control characters are not.

### 6.3 Backups

Only for a SQLite database file, and only when `APP_BACKUP_ENABLED` is true (the default).
- **Schedule:** a backup is taken when the newest automatic one is older than
  `APP_BACKUP_INTERVAL_HOURS` (24), checked hourly and at startup.
- **Retention:** the newest `APP_BACKUP_KEEP` (14) automatic and, separately, on-request backups
  are kept.
- **Folder:** `APP_BACKUP_DIR`, or a `backups` folder next to the database.
- **Kinds:** `auto`, `manual`, `pre-restore` (taken before a restore) and `deploy` (copies made by
  the deploy scripts before migrations, never deleted by the app).
- **Items:** `name`, `kind`, `createdAt`, `sizeBytes`.
- **Restore:** command line only, with the app stopped:
  `python -m app.manage restore --name <file name>`. The restored database has every session
  revoked and unused set-password links deleted, because the backup may predate a revocation;
  everyone signs in again, and changes made after the backup (including password changes) are
  lost.
- **Shared folders:** only files named after this database (`<db>-auto-…`, `<db>-manual-…`,
  `<db>-pre-restore-…`, `<db>-<stamp>.db`) are listed, pruned or restored.
- **One at a time:** `POST /admin/backups` returns 409 `BACKUP_BUSY` while another backup runs, and
  is rate limited like other sensitive endpoints.
- **Personal data in backups:** backups contain session browser and address data until they are
  pruned (about `APP_BACKUP_KEEP` days for automatic ones). Pre-restore, deploy and on-request
  copies stay until an operator deletes them.

Other databases are backed up with their own procedure.

### 6.4 Logs

**Format:** every log line is one JSON object (or a readable console line in development, with
`APP_LOG_JSON=false`):
- `timestamp` (UTC), `level`, `event`, `logger` and `app`;
- during a request, `request_id`, the same value as `X-Request-ID`, and `client_ip` (the client's
  address as forwarded by the proxy);
- once the request is signed in, `user` (the username) and `user_id`.

Uvicorn's and SQLAlchemy's own messages use the same shape.

**Access lines:** each API request writes one `http_request` line with `method`, `route` (the
template, never the raw URL or query string), `status`, `duration_ms` and, when signed in,
`user_id`. Requests slower than `APP_SLOW_REQUEST_MS` are `slow_request` warnings instead. Set
`APP_ACCESS_LOG=false` to turn the access lines off.

**Log file:** lines are also written as JSON to `<APP_LOG_DIR>/<APP_SHORT_NAME>.log` (default
`logs`, relative to the folder the server starts in; blank logs to the console only), rotated at
`APP_LOG_FILE_MAX_MB` (10) and keeping `APP_LOG_FILE_BACKUPS` (10) old files.

**`GET /admin/logs`:**
- **Source:** reads the last 2 MB of the current file.
- **Filters:** `level` (minimum: `debug`, `info` (default), `warning`, `error`, `critical`),
  `search` (case-insensitive text anywhere on the line), `requestId` (exact) and `limit` (1–500,
  default 200).
- **Response:** `{available, file, entries}`. `available` is false without `APP_LOG_DIR`.
- **Entries:** `{timestamp, level, event, logger, requestId, fields}`, where `fields` holds every
  other key as text (at most 4,000 characters each, including tracebacks).

**`POST /client-errors`:**
- **Body:** `{kind: error|unhandledrejection|render, message, path, stack?, appVersion?}`, with
  `message` up to 500 and `stack` up to 4,000 characters. `path` is the page path; any query or
  fragment is removed.
- **Result:** logged as a `client_error` warning with the request's ID.
- **Access:** public, so crashes on the sign-in page are reported, and rate limited per client
  to `APP_TELEMETRY_RATE_PER_MINUTE` (120), separately from the sensitive endpoints.

**Redaction:** before a line is written, values under keys that name a secret (`password`,
`token`, `secret`, `authorization`, `cookie`, `api_key`, ...) become `[redacted]`, and bearer or
basic credentials, JSON Web Tokens, `password=...` assignments and cookie headers inside text are
replaced. This is a safety net; code must still not log secrets. Request bodies are never logged.

**`GET /admin/logs/files`:** `{available, files: [{name, sizeBytes, modifiedAt, active}]}`, newest
first. `active` marks the file being written to.

**`GET /admin/logs/export`:**
- **Filters:** `since` (inclusive) and `until` (exclusive), ISO-8601 with a timezone; `level`
  (minimum, default `debug`); `format` `csv` (default) or `jsonl`.
- **Result:** every matching line of the rotated and active files, oldest first, as a download
  (`Content-Disposition: attachment`). With a time filter, lines without a timestamp are left out.
  CSV has a UTF-8 byte order mark and the columns `timestamp, level, event, logger, requestId,
  fields`; cells starting with `=`, `+`, `-` or `@` get a leading `'` so spreadsheets do not run
  them. JSON Lines has one entry object (as in `/admin/logs`) per line.
- **Errors:** 400 `INVALID_RANGE` when `since` is not before `until`; 404 `LOGS_UNAVAILABLE`
  without `APP_LOG_DIR` (also for `purge` and `stream`).
- **Audit:** `system.logs_exported` with the filters.

**`POST /admin/logs/purge`:** `{before, confirm}`. `confirm` must be `DELETE`, otherwise 400
`PURGE_NOT_CONFIRMED`. Deletes rotated files whose last write is before `before`; the active file
is never deleted. Returns `{deleted: [names], freedBytes}`; audited as `system.logs_purged`.

**`GET /admin/logs/stream?level=`:** `text/event-stream`, starting at the end of the active file:
- `retry: 3000`, then an `event: ready` frame;
- `event: log` frames whose `data` is one entry object, at or above `level` (default `info`);
- a `: keep-alive` comment after 15 seconds without lines;
- after 5 minutes, `event: end` with `{"reason": "lifetime"}`. The browser reconnects, which
  checks the session again.

Proxies that buffer responses (IIS ARR by default) hold the frames back. Clients should fall back
to polling `/admin/logs` when no `ready` frame arrives within a few seconds.

### 6.5 Metrics and alerts

**`GET /admin/metrics`** returns:
- `recent` (last 5 minutes) and `hour` (last 60 minutes) golden signals: `windowMinutes`,
  `requests`, `requestsPerMinute`, `errors` (5xx), `errorRate` (0–1), `p50Ms`, `p95Ms` and `apdex`
  (0–1, null without traffic). Apdex counts requests up to `APP_APDEX_THRESHOLD_MS` (500) as
  satisfied and up to 4 times that as tolerating; 5xx responses are frustrated.
- `inFlight` (requests being served) and `apdexThresholdMs`.
- `traffic`: 60 points, one per minute, oldest first: `at`, `requests`, `errors`, `p50Ms`,
  `p95Ms`, `apdex`.
- `runtime`: `pid`, `pythonVersion`, `memoryMb`, `memoryPercent`, `cpuPercent`,
  `systemCpuPercent`, `systemMemoryPercent`, `threads`, `gcCollections` (3 generations),
  `dbPool` (`size`, `inUse`, `overflow`, `capacity`, null where the pool does not report them),
  `workerThreadsInUse` and `workerThreadsLimit` (threads serving synchronous routes).
- `runtimeHistory`: monitor samples of the last hour: `at`, `memoryMb`, `cpuPercent`,
  `dbPoolInUse`, `inFlight`.
- `dependencies`: the latest check of each outside system, critical first: `name`, `critical`,
  `up`, `latencyMs`, `checkedAt`, `error` (the exception type, or `Timeout`). The platform checks
  `Database` (critical); the email module adds `Mail server` (connects and says hello, never signs
  in; at most every 5 minutes).
- `vitals` (§6.6) and `openAlerts` (count).

Requests to the monitoring endpoints themselves (`/admin/system`, `/admin/metrics`, `/admin/logs*`,
`/admin/alerts*`, `/client-errors`, `/client-metrics`, `/health/*`) are not counted in the signals. The live log stream is also left out of the System Health route
timings and slow-request warnings, since it stays open for minutes.
All values are in memory per process and reset on restart.

**Monitor:** every `APP_MONITOR_INTERVAL_SECONDS` (15) a background job (`monitor` in System
Health) samples the runtime, runs due dependency checks in their own small thread pool with a
timeout, and evaluates the alert rules:

| Rule | Warning | Critical |
| --- | --- | --- |
| `error_rate` (5 min, at least 20 requests) | 1% | 5% |
| `latency` (p95, 5 min, at least 20 requests) | `APP_SLOW_REQUEST_MS` | 3 x that |
| `apdex` (5 min, at least 20 requests) | 0.85 or lower | 0.70 or lower |
| `memory` | `APP_ALERT_MEMORY_MB` (1024) | 1.5 x that |
| `db_pool` (connections in use) | 80% | 100% |
| `dependency` (per `subject`) | optional system down | critical system down |
| `job_failing` (per `subject`) | last run failed | |
| `backup_stale` | no automatic backup in 2 x the interval | |

**Alerts** (stored in `ops_alerts`): one open alert per rule and subject. It is updated while the
rule keeps finding the problem and resolved when it stops. With `APP_ALERT_EMAILS` and the email
module enabled, an email is queued when an alert opens, when it escalates to critical and when it
resolves; an unchanged problem sends nothing more.

**`GET /admin/alerts`:** `status` `open` (default) or `all`, `page`, `pageSize` (section 8 shape),
plus `notify` (the configured addresses). Open alerts come first, then critical, then newest. Items:
`id`, `rule`, `subject`, `severity`, `status` (`open`, `resolved`), `message`, `value`, `openedAt`,
`lastSeenAt`, `resolvedAt`, `acknowledgedAt`, `acknowledgedBy`.

**`POST /admin/alerts/{id}/acknowledge`:** sets `acknowledgedAt` and `acknowledgedBy` (once; later
calls keep the first). Audited as `system.alert_acknowledged`.

### 6.6 Web Vitals

`POST /client-metrics` takes 1–20 items `{name, value, page}`: `name` is `LCP`, `INP`, `CLS`, `FCP`
or `TTFB`; `value` is milliseconds (CLS is a score), 0–600,000; `page` is the page path (up to 200
characters). Query, fragment and ID-like segments are removed (`/requests/42` becomes
`/requests/:id`); at most 200 pages are kept, the rest count as `(other pages)`. Public, so the
sign-in page is measured too, and rate limited like `/client-errors` (`APP_TELEMETRY_RATE_PER_MINUTE`); 202.

`/admin/metrics` `vitals` lists `page`, `name`, `count`, `p75` (of the latest 500 values) and
`rating` (`good`, `needs-improvement`, `poor`, using the web.dev thresholds).

## 7. Authentication and CSRF

Local accounts with Argon2id password hashes. Accounts are created by administrators; the first
`SUPER_ADMIN` comes from the CLI (`uv run python -m app.manage create-superadmin`). External login
providers (Keycloak, LDAP) are planned as optional modules.

### Endpoints

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/v1/auth/login` | public | `{username, password}`; sets the session cookies and returns the current user |
| `POST /api/v1/auth/refresh` | refresh cookie + CSRF | Rotates the refresh token and issues a new access token |
| `POST /api/v1/auth/logout` | public, idempotent | Revokes the session (CSRF checked when a session exists) and clears cookies |
| `GET /api/v1/auth/me` | signed in | Current user; allowed while a password change is pending |
| `POST /api/v1/auth/password` | signed in + CSRF | `{currentPassword, newPassword}`; signs out the user's other sessions |
| `POST /api/v1/auth/password-link/inspect` | public (the token is the credential) | `{token}` → `{username, displayName}` for a valid one-time link |
| `POST /api/v1/auth/password-link/complete` | public (the token is the credential) | `{token, newPassword}`; sets the password, unlocks the account and revokes every session |
| `GET /api/v1/admin/users` | `ADMIN` or `SUPER_ADMIN` | Paginated account list; optional `search`, `role`, `status`, `sort`, `order` (see Account list) |
| `GET /api/v1/admin/users/export?format=csv\|xlsx` | `ADMIN` or `SUPER_ADMIN` | The whole filtered list as a file (not paginated; at most 10,000 rows); audited |
| `POST /api/v1/admin/users` | `ADMIN` or `SUPER_ADMIN` + CSRF | Create an active account with a temporary password or an emailed set-password link; returns 201 |
| `POST /api/v1/admin/users/bulk` | `ADMIN` or `SUPER_ADMIN` + CSRF, sensitive limit | `{action, userIds}`; one action on up to 100 accounts, reported per account |
| `PATCH /api/v1/admin/users/{user_id}` | `ADMIN` or `SUPER_ADMIN` + CSRF | Update display name, email, role and/or active state |
| `DELETE /api/v1/admin/users/{user_id}` | `ADMIN` or `SUPER_ADMIN` + CSRF, sensitive limit | Delete the account, or anonymise it when it has history; returns `{outcome}` |
| `POST /api/v1/admin/users/{user_id}/unlock` | `ADMIN` or `SUPER_ADMIN` + CSRF | Clear every lock on the account, including one that needs an administrator |
| `POST /api/v1/admin/users/{user_id}/reset-password` | `ADMIN` or `SUPER_ADMIN` + CSRF | Set a temporary password (forces a change, revokes sessions) or email a reset link |
| `GET /api/v1/auth/sessions` | signed in (password changed) | The caller's active sessions (see Sessions and refresh) |
| `DELETE /api/v1/auth/sessions/{id}` | signed in + CSRF | Sign out one of the caller's other sessions; 400 `CURRENT_SESSION` for the session in use, 404 `SESSION_NOT_FOUND` otherwise |
| `POST /api/v1/auth/sessions/revoke-others` | signed in + CSRF | Sign out every other session of the caller; returns `{count}` |
| `GET /api/v1/admin/users/{user_id}/sessions` | `ADMIN` or `SUPER_ADMIN` | That user's active sessions |
| `POST /api/v1/admin/users/{user_id}/sessions/revoke` | `ADMIN` or `SUPER_ADMIN` + CSRF | Sign that user out everywhere; returns `{count}` |

Usernames are trimmed and case-insensitive. The current user is
`{id, username, displayName, email, role, mustChangePassword, preferences, session}`.

`session` is `{idleExpiresAt, expiresAt}` (UTC) for the session making the request: when it ends
if it is not refreshed, and when it ends regardless (see Sessions and refresh).

`preferences` is `{theme, accent, customAccent, layout, density}`, saved on the account so it follows the
user to other devices. `PUT /api/v1/auth/preferences` (signed in + CSRF) replaces it and returns
the current user.
- `theme`: `light`, `dark` (the default) or `system` (follow the operating system).
- `accent`: a palette name owned by the frontend (`^[a-z][a-z0-9-]{0,30}$`), `custom`, or null for
  the brand colour. The frontend falls back to the brand colour for names it does not know.
- `customAccent`: `#RRGGBB`, used when `accent` is `custom`; the frontend adjusts it for contrast.
- `layout`: `sidebar` (the default) or `top`.
- `density`: `comfortable` (the default) or `compact`, the row height and spacing of lists.

Stored values that no longer validate read back as the defaults.

Administrators may manage `USER` accounts only; their list contains only those accounts. A request
for an account outside that scope returns the same 404 as an unknown account. `SUPER_ADMIN` may
manage every role and creates `USER` by default unless a role is specified. Only a
`SUPER_ADMIN` can create or assign `ADMIN` and `SUPER_ADMIN`. Usernames cannot be changed through
this API. Usernames matching `deleted-<number>` are reserved for deleted accounts (422 on create).

**Account list:**
- **Filters:** `role` (`USER`, `ADMIN`, `SUPER_ADMIN`) and `status` (`active`, `inactive`,
  `locked`) combine with `search`. Each account has exactly one status: `inactive` when
  deactivated; otherwise `locked` when it needs an administrator unlock (`requiresUnlock`) or
  `lockedUntil` is in the future; otherwise `active`.
- **Scope:** an `ADMIN` filtering on `ADMIN` or `SUPER_ADMIN` gets an empty page, not 403, as if
  no such accounts existed.
- **Sorting:** `sort` is `username` (the default), `displayName` (case-insensitive), `role` (by
  privilege, `USER` lowest), `lastLoginAt` or `createdAt`; `order` is `asc` (the default) or
  `desc`. Accounts that never signed in come last in both orders. Ties are broken by `id` in the
  same direction. Unknown values return 422.
- **Deleted accounts** are never listed, and every management route returns 404 for them.

**Export:** `GET /admin/users/export` takes `format` (`csv`, the default, or `xlsx`) and the
list's filters and sort, and returns every matching account in the role scope above as an
attachment named `{shortName}-users-{UTC time}.{format}`. Columns: `username`, `displayName`,
`email`, `role`, `status`, `lastLoginAt`, `createdAt` (ISO 8601 UTC). Password hashes, tokens and
lock counters are never exported. Text that a spreadsheet would run as a formula gets a leading
apostrophe. More than 10,000 matching accounts returns 400 `USERS_EXPORT_TOO_LARGE`; narrow the
filters. Each download is audited as `users.export`. It uses the session cookie (a GET, so no
CSRF).

**Delete:** `DELETE /admin/users/{user_id}` returns `{outcome: "deleted" | "anonymised"}`.
- **Refusals:** 409 `LAST_SUPER_ADMIN` for the final active `SUPER_ADMIN` (checked first), 409
  `USER_IS_SELF` for the caller's own account (even for an `ADMIN`), 404 `USER_NOT_FOUND` for an
  unknown, out-of-scope or already deleted account.
- **Deleted:** the row and its sessions and password links are removed, but only when the
  account never signed in (`lastLoginAt` is null) and no registered reference check reports data.
- **Anonymised:** otherwise the row stays so other records keep pointing at it. It becomes
  inactive. Its username becomes `deleted-{id}`, its display name `Deleted user`, and its email
  and preferences are cleared. Its password can never match, its locks are cleared, its sessions
  and password links are deleted, and the deletion time is stored (`deleted_at`, not part of
  the API). It cannot sign in and is hidden everywhere above.
- **Audit:** existing audit rows keep the old username, since they store names rather than a
  foreign key. The deletion is audited as `users.delete` with the original `username`, `outcome`
  and `references` (the names of checks that found data).
- **Reference checks:** a feature or module whose tables point at accounts registers one in
  `register(registrar)`: `registrar.add_user_reference(name, check)`, where
  `check(session, user_id) -> bool` reports whether data refers to the account. The `requests`
  example feature registers `requests`. The platform never imports the feature.

**Bulk:** `POST /admin/users/bulk` takes `{action, userIds}`. `action` is `activate`,
`deactivate`, `revokeSessions` or `delete`. `userIds` holds 1–100 unique positive IDs (otherwise
422). The response is `{results, succeeded, failed}`. `results` lists `{userId, ok, outcome, code,
message}` in request order.
- **Outcomes:** `activated`, `deactivated`, `unchanged` (already in that state), `revoked`,
  `deleted` or `anonymised`.
- **Failures:** each account gets the single-account rules. A refused account (`USER_NOT_FOUND`,
  `USER_IS_SELF`, `LAST_SUPER_ADMIN`) is a failed item with `code` and `message`, and does not
  stop the others. The request still returns 200.
- **Transaction:** all changes commit together. Accounts are locked and processed in `id` order.
- **Audit:** each change is audited individually with `bulk: true`.

Revoking your own sessions in bulk is allowed, as with the single route.

Create takes exactly one of `temporaryPassword` or `sendSetupLink: true`; reset takes exactly one
of `temporaryPassword` or `sendLink: true` (otherwise 422). A temporary password is never returned
or logged, must satisfy `AUTH_PASSWORD_MIN_LENGTH`, and must be changed at the next sign-in.
Resetting with one clears every lock and revokes every session.

**Emailed set-password links:**
- **Availability:** they need the `email` module and `APP_PUBLIC_URL`. `GET /api/v1/meta` reports
  this as `passwordLinks`.
- **Errors:** otherwise 400 `PASSWORD_LINK_UNAVAILABLE`, or 400 `USER_EMAIL_REQUIRED` when the
  account has no email address.
- **The link:** `{APP_PUBLIC_URL}/set-password#token=...`, valid once for
  `AUTH_PASSWORD_LINK_HOURS` (24). The token is in the URL fragment, so it never reaches server
  logs. Only its SHA-256 is stored, and issuing a new link invalidates earlier unused ones.
- **Reset by link:** the current password keeps working until the link is used.
- **Completing a link:** sets the password without a forced change, clears locks, and revokes
  every session.
- **Invalid links:** unknown, used, expired and inactive-account links all return the same
  400 `PASSWORD_LINK_INVALID`.

Deactivation revokes every session; role changes are effective on the next authenticated request.
Unlock is idempotent.

The final active `SUPER_ADMIN` cannot be demoted or deactivated (409 `LAST_SUPER_ADMIN`, checked
first). Administrators cannot deactivate their own account or change their own role through
`PATCH` (409 `USER_IS_SELF`). This is checked before the role scope, so an `ADMIN` gets
`USER_IS_SELF` rather than 404. Sending one's current role or `isActive: true` unchanged is
allowed. A `SUPER_ADMIN` may edit their own display name and email here; an `ADMIN`'s own account
stays outside their scope (404). Updates, unlocks and password resets
use an immediate write transaction on SQLite. On databases with row locks, they lock the affected
account and, before a `SUPER_ADMIN` changes a role or status, the active super-admin accounts.
SQLite concurrency is tested; validate locking against Oracle before relying on it in production.

Successful administrative changes emit structured log events and, when the `audit` module is
enabled, audit events (section 9). Managed users include `lockedUntil` (end of the latest
per-network lock) and `requiresUnlock` (only an administrator can sign them back in).
The basic management screen is at `/admin/users`. Its role-aware navigation and controls are for
convenience only; the API enforces the authorization rules above.

### Cookies

Names are prefixed with the app's short name (`{shortName}_access`, `_refresh`, `_csrf`), so apps
sharing a host stay isolated. All are `Secure`, `SameSite=Strict`, `Path=/`, and live as long as
the absolute session lifetime.

| Cookie | HttpOnly | Content |
| --- | --- | --- |
| `_access` | yes | Signed JWT (HS256), valid `AUTH_ACCESS_TOKEN_MINUTES` (15) |
| `_refresh` | yes | Opaque token, stored only as a SHA-256 hash; rotated on every refresh |
| `_csrf` | **no** | Session-bound token the frontend copies into the CSRF header |

`Secure` cookies need HTTPS; browsers make an exception for `http://localhost`, so local
development works with the defaults. For other plain-HTTP hosts set `AUTH_COOKIE_SECURE=false`;
never in production.

The access token is checked against the session and user on every request, so sign-out,
deactivation, role changes and password changes take effect immediately.

### CSRF

Every `POST`, `PUT`, `PATCH` and `DELETE` to an authenticated route must send the `_csrf` cookie
value in the `X-CSRF-Token` header. `GET /api/v1/meta` returns both names as
`auth.csrfCookie` and `auth.csrfHeader`; clients must read them from there. Public routes must not
change user state. Login relies on the JSON body plus `SameSite=Strict`.

### Sessions and refresh

- Idle timeout `AUTH_SESSION_IDLE_MINUTES` (10) is measured from the last refresh; absolute
  lifetime `AUTH_SESSION_ABSOLUTE_HOURS` (168) from login. Requests themselves extend neither; only
  a refresh moves the idle deadline. Every authenticated request checks both, so an access token
  that is still valid stops working (401 `SESSION_EXPIRED`) once its session is idle-expired. The
  web client refreshes when the access token expires and, while the user clicks, types or scrolls,
  at most once a minute, so a user who keeps working stays signed in; a tab that only polls does
  not.
- The current user's `session` reports both deadlines. `idleExpiresAt` moves on every refresh;
  `expiresAt` never moves. To keep a session alive (for example from an expiry warning), the client
  calls `/auth/refresh`, which returns the current user with the new deadlines. When `expiresAt` is
  not later than `idleExpiresAt`, refreshing cannot extend the session.
- On `401 ACCESS_TOKEN_EXPIRED` the client calls `/auth/refresh` once (single-flight across
  concurrent requests) and retries the original request. Any other 401 means "sign in again".
- Concurrent refreshes from several tabs are safe: a refresh token replaced within the last
  `AUTH_REFRESH_GRACE_SECONDS` (30) returns 200 with message *Session was already refreshed* and no
  cookies, because the browser already holds the new ones. Reuse after the grace period is treated
  as theft: the whole session is revoked.
- **Session lists** contain sessions that are not revoked, expired or idle, most recently used
  first. Each item is `{id, createdAt, lastUsedAt, expiresAt, userAgent, ipAddress, current}`:
  - `id` is a 20-character public handle, not the internal session ID;
  - `userAgent` is the raw header (up to 300 characters, control characters removed) for the
    frontend to turn into a label such as "Edge on Windows";
  - `ipAddress` is null when the address is not a valid IP;
  - `lastUsedAt` changes on sign-in and refresh, about every `AUTH_ACCESS_TOKEN_MINUTES`.
- **Retention:** the browser and address are personal data. A cleanup job deletes sessions a day
  after they end, with their details, and deletes set-password links 7 days after use or expiry.

### Lockout (progressive, per username and network)

Failures are counted per **username and client network** (IPv4 /24, IPv6 /64), for known and
unknown names alike:
- **Timed locks:** after `AUTH_LOCKOUT_THRESHOLD` (5) failures that pair is locked for
  `AUTH_LOCKOUT_MINUTES` (1). Each further cycle doubles the lock, up to
  `AUTH_LOCKOUT_MAX_MINUTES` (30). During a lock, sign-in returns 423 `ACCOUNT_LOCKED` with
  `Retry-After`, even for a correct password.
- **Scope:** a lock from one network does not lock the user out from another.
- **Administrator unlock:** after `AUTH_LOCKOUT_ADMIN_AFTER_CYCLES` (5; `0` turns this off) cycles
  from one network, the *username* is locked everywhere until an administrator unlocks it. This
  happens for unknown names too, so the lock reveals nothing; existing accounts show
  `requiresUnlock`. If every administrator is locked out, run
  `python -m app.manage unlock --username <name>` on the server.
- **Reset:** a successful sign-in resets that pair.
- **Turning it off:** `AUTH_LOCKOUT_THRESHOLD=0` turns lockout off, which production refuses.
- **No disclosure:** wrong passwords, unknown users and inactive accounts return the same 401 with
  comparable timing, and locks return the same 423 whether or not the account exists.

### Rate limits and request limits

Limits are kept in memory per process, which matches the single worker.
- **API requests:** limited per client (IPv4 address, IPv6 /64) to `APP_RATE_LIMIT_PER_MINUTE`
  (300). Only `/health/live` is exempt; readiness touches the database and is limited.
- **Sign-in:** additionally limited per client to `AUTH_LOGIN_RATE_PER_MINUTE` (10) and per
  username and client network to `AUTH_LOGIN_USER_RATE_PER_MINUTE` (5), so guessing from one
  network cannot block the owner elsewhere.
- **Other sensitive endpoints:** refresh, password change, the password-link endpoints, account
  delete and bulk account actions are limited to `AUTH_SENSITIVE_RATE_PER_MINUTE` (30) per client.
- **Responses:** these carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset`. A
  refusal is 429 `RATE_LIMITED` with `Retry-After`.
- **Request size:** bodies over `APP_MAX_BODY_BYTES` (1 MiB) get 413 `BODY_TOO_LARGE`, and URLs
  over `APP_MAX_URL_LENGTH` (4096) get 414 `URL_TOO_LONG`, before any body is parsed.
- **Production:** turning rate limiting off is refused.

### Status and error codes

| Status | `errorCode` | Meaning |
| --- | --- | --- |
| 401 | `INVALID_CREDENTIALS` | Sign-in failed |
| 401 | `NOT_AUTHENTICATED` | No, invalid or revoked session |
| 401 | `ACCESS_TOKEN_EXPIRED` | Call `/auth/refresh`, then retry |
| 401 | `SESSION_EXPIRED` | Idle or absolute limit reached; sign in again |
| 403 | `FORBIDDEN` | Role too low |
| 403 | `CSRF_FAILED` | Missing or wrong CSRF header |
| 403 | `PASSWORD_CHANGE_REQUIRED` | Only `/auth/me`, `/auth/password` and `/auth/logout` are allowed |
| 423 | `ACCOUNT_LOCKED` | Locked for this network (`Retry-After`), or until an administrator unlocks |
| 429 | `RATE_LIMITED` | Too many requests; wait `Retry-After` seconds |
| 413 | `BODY_TOO_LARGE` | Request body over the limit |
| 414 | `URL_TOO_LONG` | Request address over the limit |
| 400 | `WRONG_CURRENT_PASSWORD`, `PASSWORD_POLICY` | Password change rejected |
| 400 | `PASSWORD_LINK_INVALID`, `PASSWORD_LINK_UNAVAILABLE`, `USER_EMAIL_REQUIRED` | Set-password link problems |
| 404 | `USER_NOT_FOUND` | Unknown or out-of-scope account |
| 400 | `CURRENT_SESSION` | Use sign-out to end the session in use |
| 404 | `SESSION_NOT_FOUND` | Unknown, ended or another user's session |
| 503 | `MAINTENANCE` | Maintenance mode; `message` is for the user |
| 503 | `DATABASE_UNAVAILABLE` | No free database connection, or the database cannot be reached; retry after `Retry-After` seconds. Coding errors such as a missing table stay 500 `INTERNAL_ERROR` |
| 409 | `BACKUP_UNAVAILABLE` | Backups need a SQLite database file |
| 409 | `BACKUP_BUSY` | Another backup is running |
| 409 | `USERNAME_EXISTS` | Username is already in use |
| 409 | `LAST_SUPER_ADMIN` | Change would leave no active `SUPER_ADMIN` |
| 409 | `USER_IS_SELF` | Administrators cannot delete, deactivate or change the role of their own account |
| 400 | `USERS_EXPORT_TOO_LARGE` | Account export over 10,000 rows; narrow the filters |

### Roles

`SUPER_ADMIN` > `ADMIN` > `USER`. Routes declare a minimum with `require_role(Role.ADMIN)`; any
other route uses `CurrentUser`. A test fails if an API route outside the documented public list
does not depend on authentication.

## 8. Pagination

The user list uses page-number pagination:

```text
GET /api/v1/admin/users?page=1&pageSize=25&search=alice&status=active&sort=username&order=asc
```

`page` defaults to 1 and is bounded to 1–10,000. `pageSize` defaults to 25 and is bounded to
1–100. `search` is optional and limited to 100 characters. Results have a stable ordering: the
chosen `sort` (default `username` ascending), then `id` in the same direction (section 7). A page beyond the last page returns an empty `items`
array with the requested `page` and the actual `total`/`totalPages`; an empty result has
`totalPages: 0`.

The standard success envelope's `data` contains:

```json
{
  "items": [],
  "page": 1,
  "pageSize": 25,
  "total": 0,
  "totalPages": 0
}
```

Each item exposes account identity, role, active and forced-password-change flags, lock expiry,
last sign-in and creation time. Password hashes, refresh tokens and failed-login counters are never
included.

## 9. Optional module endpoints

Module routes exist only when the module is enabled through `APP_MODULES`; otherwise they return
404. `openapi.json` is exported with **every catalog module enabled**, so generated frontend types
cover all module APIs; the frontend shows a module only when `/api/v1/meta` lists it.

### Calendar (`calendar`)

All dates are inclusive ISO `YYYY-MM-DD` dates with no time of day. `GET /calendar` accepts
`start` and `end`, up to 62 days inclusive, and returns `{items, week}` for any signed-in user.
`week.workingDays` uses 0 for Monday through 6 for Sunday; it defaults to `[0,1,2,3,4]`.
Events include their `id`, original `occurrenceDate`, displayed dates, title, optional
description, `annual`, `nonWorking`, `exception` and current `version`. Calendar content is
shared with every signed-in user. An excessively large result returns 400 `CALENDAR_TOO_MANY`;
an invalid range returns 400 `CALENDAR_INVALID_RANGE`.

The following paths are relative to `/api/v1/calendar`. All writes require `ADMIN` or
`SUPER_ADMIN` and CSRF:

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /events` | admin + CSRF | Create a one-time or annual event; 201 |
| `GET /events/{id}` | signed in | Get an event's series definition |
| `PUT /events/{id}` | admin + CSRF | Update the whole event, including its `version` |
| `DELETE /events/{id}?version=...` | admin + CSRF | Delete the event and its exceptions |
| `GET /series?page=1` | admin | Annual definitions, 25 per page: `{items,page,totalPages}` |
| `GET /events/{id}/exceptions` | admin | List changed and deleted occurrences |
| `PUT /events/{id}/occurrences/{original}` | admin + CSRF | Change one annual occurrence; body includes `version` |
| `DELETE /events/{id}/occurrences/{original}?version=...` | admin + CSRF | Cancel one occurrence |
| `DELETE /events/{id}/exceptions/{original}?version=...` | admin + CSRF | Restore one occurrence |
| `PUT /week` | admin + CSRF | Replace `{workingDays,version}` |

`original` is the annual occurrence's original start date, even if it was moved. Events and
individual occurrences span at most 366 days. February 29 endpoints only repeat in valid years.
Stale versions return 409 `CALENDAR_CONFLICT`; changing a series' dates or recurrence while it
has exceptions returns 409 `CALENDAR_EXCEPTIONS_EXIST`. Resolve exceptions first. Missing events
and occurrences return 404. Writes emit `calendar.*` audit events in the same transaction when
the audit module is enabled. The calendar does not itself schedule work or notify users.

### Audit log (`audit`)

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/audit/events` | `ADMIN` or `SUPER_ADMIN` | Paginated trail, newest first (`occurredAt`, then `id`, descending) |
| `GET /api/v1/audit/actions` | `ADMIN` or `SUPER_ADMIN` | Distinct recorded action names, for filters |
| `GET /api/v1/audit/events/export` | `SUPER_ADMIN` | Download matching events as CSV or Excel; audited |
| `POST /api/v1/audit/events/purge` | `SUPER_ADMIN` + CSRF | `{before, confirm: "DELETE"}`; delete events before a time now; audited |

`/audit/events` uses the pagination shape of section 8 with optional filters: `action` (exact),
`outcome` (`success` or `failure`), `actor` (case-insensitive part of the username), `targetType`,
`targetId` (exact), `since` (inclusive) and `until` (exclusive) as ISO-8601 date-times. `since` not
earlier than `until` returns 400 `AUDIT_INVALID_RANGE`. Each item has `id`, `occurredAt`, `action`,
`outcome`, `actorId`, `actorUsername`, `targetType`, `targetId`, `requestId`, `clientIp` and
`details` (an object of string, number, boolean or null values, or `{"raw": ...}` if clipped).
There is no write endpoint: events are recorded by the server in the same transaction as the
change they describe.

`/audit/events/export` takes the same filters plus `format` `csv` (default) or `xlsx`, and returns
the matching events oldest first as a download, with the columns `occurredAt, action, outcome,
actorId, actorUsername, targetType, targetId, requestId, clientIp, details` (times as ISO-8601 UTC
text; formula-like cells get a leading `'`, as in the log export). More than 100,000 matches return
400 `AUDIT_EXPORT_TOO_LARGE`; narrow the filters. Audited as `audit.exported` with `format` and
`rows`.

`/audit/events/purge` deletes events that occurred before `before` (ISO-8601 with a timezone,
not in the future: 400 `AUDIT_PURGE_FUTURE`). `confirm` must be `DELETE` (400
`AUDIT_PURGE_NOT_CONFIRMED`). Returns `{deleted}`. The deletion is audited as `audit.purged`
(with `before` and `deleted`) in the same transaction, so the record of the purge is kept. The
daily retention job (`AUDIT_RETENTION_DAYS`) keeps running regardless.

Platform action names are stable: `auth.login` (success or failure, with `reason`),
`auth.logout`, `auth.account_locked`, `auth.refresh_reuse`, `auth.password_changed`,
`users.create`, `users.update` (details `fields`, `role`, `is_active`; detail keys are not
camel-cased), `users.unlock`, `users.password_reset`, `users.sessions_revoked` (`count`),
`users.delete` (`outcome`, `references`) and `users.export` (target type `users`; `format`,
`rows` and the filters). Changes made through bulk actions add `bulk: true`. User events also
carry the target's `username`, which for `users.delete` is the name before anonymisation. Failed sign-ins for unknown accounts store the attempted username in `details`.

### Email (`email`)

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `POST /api/v1/email/test` | `ADMIN` or `SUPER_ADMIN` + CSRF | Queue a test email to `{"to": "address"}`; returns 202 with `data: null` |
| `GET /api/v1/email/outbox` | `ADMIN` or `SUPER_ADMIN` | Paginated outbox (section 8 shape), newest first; optional `status` (`pending`, `sent`, `failed`) |
| `POST /api/v1/email/outbox/{email_id}/retry` | `ADMIN` or `SUPER_ADMIN` + CSRF | Requeue a `failed` message (attempts reset); 409 `EMAIL_NOT_FAILED` otherwise, 404 `EMAIL_NOT_FOUND` if missing |

Outbox items have `id`, `createdAt`, `recipients` (array), `subject`, `status`, `attempts`,
`nextAttemptAt`, `sentAt` and `lastError`. Message bodies are not returned. An invalid `to`
address is a 422 validation error; a message the server's own checks reject is 400
`EMAIL_INVALID_MESSAGE`. Audit actions: `email.test` and `email.retry`.

### Spreadsheet import (`spreadsheet_import`)

Features register imports (`Registrar.add_spreadsheet_import`); `{key}` is one of them (lowercase
letters, digits and hyphens). Every route needs a signed-in user whose role is at least the
import's minimum (403 `FORBIDDEN` otherwise); an unknown key is 404 `IMPORT_NOT_FOUND`.

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/imports` | signed in | `[{key, title}]` for the imports the caller may use |
| `GET /api/v1/imports/{key}` | import's role | `{key, title, returnPath, maxRows, maxFileBytes, columns: [{key, header, required, hint}]}` |
| `GET /api/v1/imports/{key}/template` | import's role | An empty .xlsx with the column headings (attachment) |
| `POST /api/v1/imports/{key}/preview` | import's role + CSRF | Multipart `file`; checks every row, saves nothing |
| `POST /api/v1/imports/{key}/commit` | import's role + CSRF | Multipart `file`, `sha256` (from the preview), optional `operationId` (from the preview), `skipInvalid` (`true`/`false`, default false); saves the accepted rows |

- **Preview:** `{operationId, fileName, sheet, sha256, totalRows, validRows, invalidRows, ignoredHeaders,
  rows: [{row, values, problems: [{column, message}]}]}`. `row` is the Excel row number,
  `values` is keyed by column key (dates as ISO 8601 text), and a problem's `column` is null when
  it concerns the whole row.
- **Commit:** `{saved, skipped}`, message `Imported {saved} rows`. All rows are saved in one
  transaction together with the audit event `spreadsheet_import.saved` (target type
  `spreadsheet_import`, target ID the key; details `file`, `sha256`, `saved`, `skipped`).
- **Retry protection:** Send the preview's `operationId` (32 lowercase hexadecimal characters)
  as a multipart commit field. For the same user and import key, retrying that operation with
  the same checksum and `skipInvalid` returns the saved counts without another write or audit
  event. Different inputs after success return 409 `IMPORT_OPERATION_CONFLICT`. Each new preview
  starts a new operation. Legacy clients omitting the field do not get retry protection.
- **Errors:** 409 `IMPORT_FILE_CHANGED` when the file's checksum differs from `sha256`; 422
  `IMPORT_HAS_PROBLEMS` when rows have problems and `skipInvalid` is false; 422
  `IMPORT_NOTHING_TO_SAVE` when no row is valid; 503 `IMPORT_BUSY` when other workbooks kept the
  parser busy for 30 seconds. A refused file is `IMPORT_{REASON}`: 413 `IMPORT_TOO_LARGE`, or
  422 `IMPORT_EMPTY`, `IMPORT_NOT_XLSX`, `IMPORT_LEGACY_OR_PROTECTED`, `IMPORT_MACROS`,
  `IMPORT_UNREADABLE`, `IMPORT_NO_SHEET`, `IMPORT_NO_HEADER`, `IMPORT_MISSING_COLUMNS`,
  `IMPORT_DUPLICATE_COLUMNS`, `IMPORT_NO_ROWS` or `IMPORT_TOO_MANY_ROWS`, each with a message
  for the user. An invalid `sha256` is a 422 validation error.
- **Body size:** requests under `/api/v1/imports/` may be as large as
  `SPREADSHEET_IMPORT_MAX_FILE_BYTES` plus 1 MB; larger ones get the platform's 413
  `BODY_TOO_LARGE`.

## 9a. Example app feature: Requests (`features/requests`)

An example of an app's own business code, to delete when starting a real app
(`backend/app/features/requests/README.md`). Anyone signed in submits requests; `ADMIN` and above
review everyone's requests but never decide their own.

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/requests` | signed in | `scope=mine` (default) or `scope=all` (reviewers; 403 otherwise); optional `status`, `search`; section 8 pagination, newest first |
| `POST /api/v1/requests` | signed in + CSRF | `{title, details?, category?}`; 201 with the request |
| `GET /api/v1/requests/{id}` | owner or reviewer | 404 `REQUEST_NOT_FOUND` for anyone else |
| `POST /api/v1/requests/{id}/cancel` | owner + CSRF | Pending only; 409 `REQUEST_NOT_PENDING` otherwise |
| `POST /api/v1/requests/{id}/approve` | reviewer + CSRF | `{note?}`; 403 `REQUEST_OWN_DECISION` for one's own request, 409 if already decided |
| `POST /api/v1/requests/{id}/reject` | reviewer + CSRF | `{note}`; 400 `REQUEST_NOTE_REQUIRED` without a note |

- **Items:** `{id, title, details, category, status, requester: {id, username, displayName},
  decidedBy, decisionNote, createdAt, updatedAt, decidedAt, canCancel, canDecide}`.
- **Values:** `category` is `equipment`, `access`, `training` or `other`; `status` is `pending`,
  `approved`, `rejected` or `cancelled`.
- **Permissions:** `canCancel` and `canDecide` say what the caller may do now; the server still
  checks.
- **Side effects:** decisions are audited (`requests.create`, `requests.cancel`,
  `requests.approve`, `requests.reject`). When the email module is on, the requester is emailed,
  with a link to `/requests/{id}` if `APP_PUBLIC_URL` is set.
- **Dashboard cards:** `requests_pending_review` (reviewers; pending requests they can decide,
  so excluding their own) and `requests_mine_open` (everyone).

## 10. Changing the contract

1. Change backend schemas/routes and tests.
2. `backend`: `uv run python -m app.openapi_export`.
3. `frontend`: `npm run gen:api`, fix type errors, update tests.
4. Update this file if a shared convention changed.

CI fails if `openapi.json` or the generated frontend types are stale.
