# Andromeda changelog

Changes to the Andromeda template itself. Apps built from Andromeda record their own changes in
`CHANGELOG.md` and never edit this file, so template updates merge without conflicts.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). Release tags are `andromeda-vX.Y.Z`. See
[docs/RELEASING.md](docs/RELEASING.md).

## [Unreleased]

## [0.4.0] - 2026-12-18

**Upgrade:** Stop old workers, back up the database and run `uv run alembic upgrade head`
from `backend` before starting the new version. Review the session timeout, database pool
and logging defaults below. Downgrading removes import receipts and email claims; stop
workers first and reconcile pending deliveries and uncertain imports before retrying.

### Changed

- Email workers now claim due messages before contacting SMTP. Delivery remains at-least-once;
  abandoned claims expire after 15 minutes.
- Retrying a successful spreadsheet import from the same review returns its original counts
  without saving twice. A new upload can intentionally repeat the import.
- Spreadsheet imports now guide users through upload, review and completion. Filter all, ready
  or problem rows and review every match in pages of 25 instead of only the first 200.
- Refreshed Control Center page headers and administration lists, added collapsible System Health
  navigation with section icons, and made user search update after typing pauses.
- Consolidated administration links into a role-filtered Control Center with contextual navigation
  and a single main scrolling area on larger viewports. Small or short screens use page scrolling.
  System Health separates maintenance and health checks from its summary; existing administration
  URLs and System Health query links continue to work.
- Redesigned the System Health log table with user/IP context and a selectable details panel
  showing copyable, formatted JSON from the existing log viewer response. Rows open the details,
  and the loaded recent lines have pagination. The details remain
  separate from the table and stay open when changing pages.
- **Database connections** follow DIANA's production settings: a pool of 10 connections with no
  overflow, a 30-second wait, 30-minute recycle and a pre-use check, all adjustable with the new
  `APP_DB_*` settings. **Upgrading:** Oracle deployments previously used SQLAlchemy's defaults
  (5 connections plus 10 overflow, never recycled).
- SQLite now checks foreign keys on every connection and uses write-ahead logging (WAL) for
  files, so readers no longer wait for a writer. The lock wait is `APP_DB_SQLITE_BUSY_TIMEOUT_MS`
  (5 seconds, as before). **Upgrading:** the database file gains `-wal` and `-shm` companion
  files while the app runs; copy all three if you copy the database by hand while it runs.
  App backups are still single files. Rows that already break a foreign key stay, but new writes
  that would break one are refused, as Oracle and PostgreSQL always did.
- A request that cannot get a database connection, or finds the database unreachable, now gets
  503 `DATABASE_UNAVAILABLE` with `Retry-After` instead of 500 `INTERNAL_ERROR`.
- The request session rolls back explicitly when a request fails.
- The log file is on by default: `APP_LOG_DIR` defaults to `logs` (relative to the folder the
  server starts in), so System Health → Logs works without configuration. Set it blank to log to
  the console only. **Upgrading:** a deployment that never set `APP_LOG_DIR` now creates a `logs`
  folder in its working directory; the server process needs write access there. The Windows
  kit's startup check (`setup.bat`, `service.bat install` and `start`) prints the resolved log
  file, or warns when an existing `.env` still has a blank `APP_LOG_DIR=`.
- Signed-in sessions now end after **10 minutes** without activity instead of 8 hours, with the
  warning **1 minute** before instead of 2. Activity now means using the page: clicks, key
  presses, scrolling and touches renew the session quietly (at most once a minute), and a still
  valid access token is refused (401 `SESSION_EXPIRED`) once its session is idle-expired.
  **Upgrading:** set `AUTH_SESSION_IDLE_MINUTES=480` to keep the old limit.
- Every log line written during a request now carries the client's address (`client_ip`) and,
  once signed in, the username (`user`) and `user_id`. These are personal data: they stay in the
  rotating log files (`APP_LOG_FILE_MAX_MB` × `APP_LOG_FILE_BACKUPS`, 10 MB × 10 by default).
- Recovery after an outage is automatic. The "Reconnecting" banner waits until `/health/ready`
  answers, checking again when the network returns or the tab becomes visible. The startup
  "Service unavailable" page keeps checking and opens the app by itself once the server is back.
- The error, maintenance and startup pages show animated space scenes that follow the theme and
  accent colour, instead of a plain icon.

### Removed

- The unused "session expired" page (`SessionExpiredPage`, `ERROR_PAGES.sessionExpired` and
  `ERROR_ACTIONS.signIn`). An ended session already returns to the sign-in page.

### Fixed

- Calendar exception restores and working-day edits use the version reviewed by the administrator
  instead of silently accepting newer changes. Audit and Email now indicate when previous results
  remain visible during refresh and pause paging; Email also pauses retries during refresh.
- New-app instructions now fetch updates from `template/main` even when the app uses another
  branch name.
- CSV and Excel exports now also neutralise formulas hidden behind leading spaces or control
  characters, and cells starting with `|`, a tab or a carriage return. Before, such cells could
  still run as formulas when the file was opened in a spreadsheet.

### Added

- Read-only UI/UX, maintainability and performance advisory roles, with design approval rules,
  frontend and backend playbooks, and shared handoff and verification guidance.
- Optional shared calendar with administrator-managed events, working days, annual recurrence
  and individual occurrence exceptions. Calendar content is visible to signed-in users.
  Apply database migrations before enabling `calendar`; see
  [the module guide](backend/app/modules/calendar/README.md).
- **PostgreSQL support** (`postgresql+psycopg://` URLs; `uv sync --extra postgres`). Set
  `ANDROMEDA_TEST_POSTGRES_URL` to run the backend suite there. The Windows bundle includes
  the driver. The 0.4.0 release checks ran on SQLite, not a live PostgreSQL server.
- **Oracle thick mode** (`APP_DB_ORACLE_THICK_MODE`, `APP_DB_ORACLE_CLIENT_DIR`) for servers
  that need Native Network Encryption. Instant Client is found through the configured folder,
  `ORACLE_HOME` or `PATH`, and a missing client stops startup with the folders searched. Not yet
  tested against a real Oracle server.
- `Database(url, read_only=True)` for a second database the app only reads: writes are refused
  by a statement check and, on SQLite and PostgreSQL, by the database itself. See
  `docs/database.md`.
- **Spreadsheet import module** (`APP_MODULES=spreadsheet_import`, `SPREADSHEET_IMPORT_*`
  settings): add many records from an Excel workbook (.xlsx). The page at `/imports/{key}`
  offers a template download, then checks every row and shows the problems before anything is
  saved. Rows with problems can be skipped. The import saves all accepted rows in one
  transaction with one audit event (`spreadsheet_import.saved`). The browser re-sends the file
  with the preview's checksum, so the server keeps nothing between steps and a changed file is
  refused. Old .xls, password-protected and macro-enabled files, zip bombs, too many rows and
  files over the limit (5 MB and 5,000 rows by default) are refused with clear messages.
  Formulas are never evaluated. Features register imports with
  `Registrar.add_spreadsheet_import`; see `backend/app/modules/spreadsheet_import/README.md`
  and `CONTRACT.md`.
- `ErrorScene` (`frontend/src/platform/errors`) with five scenes (lost, locked, broken, offline,
  maintenance), each built around a shaded, cratered moon. The scenes appear in the design
  gallery. They use the decorative animations `twinkle`, `sway`, `beacon` and `revolve`, which
  stop when the user prefers reduced motion.
- **IIS offline page:** while the backend is stopped or restarting, IIS shows the self-contained
  `offline.html` instead of its own 502 error, and the page retries every 15 seconds. The page
  shows the same moon, with a comet that passes behind and in front of it. The app's
  own 503 responses pass through unchanged. **Upgrading:** grant the app pool read access to
  `offline.html` (see `docs/deploy-checklist.md`). Not yet tested on a real IIS server.
- `Registrar.allow_body_size`, so a module can accept larger request bodies under its own path
  while every other route keeps `APP_MAX_BODY_BYTES`.
- Frontend `useModuleEnabled(name)`, so features show entry points only for enabled modules.
- The Requests example can be imported from Excel ("Import from Excel" on its page when the
  module is on).
- Backend dependencies `python-multipart` (form uploads) and `defusedxml` (safe XML parsing in
  openpyxl).
- Wider security coverage for built frontend bundles, static-file traversal and cache/security
  headers, API error disclosure, auth session fixation and log file boundaries. CI checks the
  built frontend for source maps, secret-looking values, development/internal addresses and
  markup blocked by the backend Content-Security-Policy.
- Browser accessibility scans with axe-core for key screens in light and dark themes (WCAG 2.0
  and 2.1 A/AA); serious and critical findings fail. Contrast and accessible-name issues found
  by the scans are fixed.
- A separate weekly and push/PR dependency-audit CI job, weekly Dependabot updates, and
  `SECURITY.md` covering reporting and time-limited, reviewed audit exceptions.
- `docs/deploy-checklist.md` for Windows/IIS installation, update, verification and rollback.
- `uv run python -m app.manage seed-demo` creates synthetic demo accounts and feature-provided
  sample data. It requires the database at the latest migration, refuses production, prompts for
  a shared password, preserves existing accounts, and rolls back if a seeder fails. The Requests
  example contributes sample requests in every status.

## [0.3.0] - 2026-12-09

### Added

- `tools/new_app.py` turns a fresh clone of the template into a new app:
  `python tools/new_app.py --name "Leave Planner" [--short-name leave_planner]
  [--remove-requests | --keep-requests] [--dry-run] [--yes]`. It sets `APP_NAME` and
  `APP_SHORT_NAME` in `backend/.env.example` and `deploy/server/env.server.example`,
  `VITE_APP_SHORT_NAME` in `frontend/.env`, resets `CHANGELOG.md` to an empty `## [Unreleased]`,
  keeps the app version at `0.1.0`, renames the `origin` remote to `template` (clearing the
  branch's upstream so a plain `git push` cannot reach the template) and, with
  `--remove-requests`, removes the Requests example, its wiring and `CONTRACT.md` §9a, creates the
  drop-table migration and regenerates the API contract when `uv`/`npm` dependencies are installed.
  It refuses a dirty working tree or an already initialised clone, and never commits.
- `README.md`, the repository's front page, and `docs/GETTING_STARTED.md`, the walkthrough from
  cloning to a running app: the new-app script, first run and administrator, branding, a first
  feature, and taking template updates (with the merge conflicts to expect).
- `frontend/.env` is committed (un-ignored in `.gitignore`) for public Vite build settings; it
  holds `VITE_APP_SHORT_NAME`, the browser-storage prefix. Never put secrets in it: `VITE_` values
  are shipped to every browser.
- Account administration: the user list filters by `role` and `status` (`active`, `inactive`,
  `locked`) and sorts by `sort`/`order`. Also new: `DELETE /admin/users/{id}`, which deletes
  accounts that never signed in and anonymises the rest; `POST /admin/users/bulk` for activate,
  deactivate, revoke sessions and delete, with per-account results; and
  `GET /admin/users/export` as CSV or XLSX (at most 10,000 rows). Features declare data that
  refers to accounts with `Registrar.add_user_reference`. A migration adds
  `auth_users.deleted_at`. The default list order is now username ascending (it was newest
  first). `PATCH /admin/users/{id}` now refuses deactivating yourself or changing your own role
  with 409 `USER_IS_SELF`.
- Users screen: role and status filters, sort and page kept in the URL; sortable columns; "Last
  signed in" and "Created" columns; row selection with bulk activate, deactivate, sign out
  everywhere and delete, with a list of the accounts that failed; single delete (removed or
  anonymised); role and active state locked when editing yourself; CSV/Excel export of the
  current filters. The design system gains `Dropdown` `disabled` and `formatDate`.
- Per-page browser tab titles ("{Page} · {App}") through `useDocumentTitle`; a page's navigation
  label is its default title.
- A sample app icon (a spiral galaxy) used as the `BrandMark` in the app and as the favicon:
  `public/brand-mark.svg`, `favicon.svg`, and 32 px and apple-touch PNGs. Replace the files to
  re-brand; without `brand-mark.svg` the mark falls back to the app's initials.
- `DataTable` `isRowSelected` highlights selected rows (the Users screen's ticked rows).
- Success toasts draw their check mark in.
- A motion system (`platform/ui/theme/motion.css`): duration and easing tokens, enter/exit, list
  and row stagger, feedback, loading, data (count-up, bar-grow, draw-in), overlay and subtle hero
  animations; `useCountUp` and `useFirstReveal`; a Motion section in `/dev/ui`. Reduced motion
  turns them off and decorative loops pause in hidden tabs.

- The current user now includes `session: {idleExpiresAt, expiresAt}`, the deadlines of the session
  making the request, so the web UI can warn before a session ends.
- Session expiry warning in the web UI. Two minutes (`SESSION_WARNING_LEAD_SECONDS`) before the
  session ends, a dialog counts down the time left:
  - **Stay signed in** refreshes the session through the client's shared single-flight refresh.
  - When the absolute limit binds, the dialog says the session cannot be extended and when it
    ends.
  - At the deadline the tab ends the session itself and shows sign-in with "Your session has
    ended."
  - Every successful refresh, including the automatic one on an expired access token, updates the
    deadlines.
- Cross-tab sign-in sync (`platform/auth/crossTab.ts`: `BroadcastChannel`, or `storage` events where
  that is missing). Signing out in one tab signs out the others, with "You signed out in another
  tab." on sign-in. A sign-in moves waiting tabs into the app. A different user signing in elsewhere
  resets the tab and its query cache. Refreshes keep the warning in every tab accurate. Messages
  carry only the user ID and the session deadlines.
- Admin user-management API with bounded pagination and search, role-scoped access, account
  creation, profile/role/active updates, unlock, temporary-password reset and last-active-superadmin
  protection. Account deactivation and password reset revoke existing sessions.
- A basic user-management screen for administrators, with search, pagination, account creation,
  editing, unlock and temporary-password reset.
- Windows/IIS deployment kit in `deploy\`, following DIANA's one-folder layout:
  - `build.bat` produces a self-contained release folder and zip with the built web UI, a
    hash-pinned runtime lock and an IIS `web.config` that proxies everything to the loopback app.
  - On the server, the app runs in a CMD window (`setup.bat`, then `run.bat`) or as a WinSW
    Windows service (`service.bat install|start|stop|restart|status|remove`) under its own
    `NT SERVICE` account.
  - Both methods create `.env` with a generated secret, install changed dependencies, back up
    SQLite before migrating and prompt for the first administrator.
  - Updates are applied by copying a new release over the folder.
  - `APP_PORT` in `.env` sets the loopback port.
  - As in DIANA, the server folder keeps settings in `.env`, which is copied from a dedicated
    `env.server.example`. Secrets go in a `secrets\app.env` overlay, holding a generated
    `AUTH_SECRET_KEY` and a database password that is prompted once. A corporate CA goes in
    `certs\`.
  - Setup tells a configuration refusal apart from a broken `.venv`, and rebuilds the latter
    automatically.
  - Releases include the Oracle driver and a `.gitignore`.
- Settings also load `secrets/app.env`, which overrides `.env`.
- `APP_CA_BUNDLE` (PEM CA bundle) and `APP_TLS_VERIFY` (refused as `false` in production) for
  outbound TLS. Integrations use them through `app.platform.tls`.
- Audit trail: a platform `AuditRecorder` interface records sign-in, sign-out, lockout,
  refresh-token reuse, password change and administrator user changes in the same transaction
  as the change. The first optional module, **`audit`** (`APP_MODULES=audit`), stores events in
  an `audit_events` table, deletes them after `AUDIT_RETENTION_DAYS`, and serves a filtered,
  paginated trail to administrators (`/api/v1/audit/events`, `/api/v1/audit/actions`).
- `openapi.json` now includes every catalog module's API. Modules may declare placeholder
  `contract_env` values so required settings do not block the export.
- Email: a platform `EmailSender` interface and `compose()` layout (text plus escaped HTML) queue
  mail in the caller's transaction. The **`email`** module (`APP_MODULES=email`, `EMAIL_*`
  settings) stores mail in an `email_outbox` table and delivers it in the background over SMTP:
  STARTTLS by default, TLS trust from `APP_CA_BUNDLE`, retries with back-off. Administrators can
  send a test email, review the outbox and retry failed messages. The Windows deploy scripts ask
  once for the SMTP password and store it in `secrets\app.env`.
- Opt-in backend hosting of the built frontend through `APP_STATIC_DIR`. API paths keep the JSON
  404, dotfiles and path traversal are refused, and hashed assets are cached as immutable.
- `create-superadmin --if-no-users`, which exits without prompting once any account exists.
- Home dashboard API (`GET /api/v1/dashboard`): role-filtered stat cards.
  - The platform supplies account, session, locked and password-change counts.
  - The `audit` and `email` modules add failed sign-ins and undelivered email.
  - App features and modules contribute cards with `Registrar.add_dashboard_cards`.
- Frontend design system in `frontend/src/platform/ui` (TypeScript; structure informed by the
  DIANA frontend, code rewritten):
  - Colour tokens: primary `#75C0FF` with navy `#2B2D80` text and secondary `#2B2D80`, with
    contrast checked by tests in light and dark.
  - Light, dark and system themes.
  - A collapsible sidebar shell whose navigation items carry an icon, a section and a minimum
    role.
  - Core, form, feedback, data and chart components; charts use Chart.js (MIT) and load on
    demand.
  - Shared error pages (404, 403, 500, 503, session expired).
  - A development-only gallery at `/dev/ui`.
  - Apps re-brand by editing `src/app/brand.css`.
- Administrator screens for the optional modules:
  - **Audit log** (`/admin/audit`): filters, pagination and an event details dialog.
  - **Email** (`/admin/email`): the outbox with a status filter, retry of failed messages, and
    "Send test email".
  - They appear only when the backend enables the module.
- End-to-end tests (`e2e/`, Playwright) against the built frontend served by the real backend:
  - sign-in, theme and not-found;
  - the user lifecycle with a forced password change and role limits;
  - the audit log;
  - the email outbox and retry.

  They run in CI after the backend and frontend jobs.
- Operations (platform, `app/platform/ops/`):
  - **Request metrics:** every response carries `X-Response-Time`; requests over
    `APP_SLOW_REQUEST_MS` are logged as `slow_request`; API timings per route template
    (p50/p95/p99, never raw IDs) and the latest unhandled errors are kept in memory.
  - **System Health** (`GET /admin/system`, SUPER_ADMIN): version, uptime, database latency,
    modules, maintenance, background jobs (with status from a new job monitor that the audit
    and email modules also report to), route timings and recent errors.
  - **Maintenance mode** (`PUT /admin/maintenance`, SUPER_ADMIN): stored in the new `app_state`
    table. Administrators keep working; everyone else gets 503 `MAINTENANCE` with the
    administrator's message. `/meta` exposes it to the frontend.
  - **SQLite backups:** daily online backups into a `backups` folder next to the database, keeping
    the newest 14 (`APP_BACKUP_*`). The API lists them and backs up on request, and
    `manage backup` / `manage restore --name` work from the command line. A restore checks the
    file, saves the current database first, then signs everyone out and cancels unused
    set-password links. The deploy scripts' pre-migration copies are listed but never deleted,
    and files of other databases in a shared folder are ignored.
  - **Session management:** sessions record the browser and IP address. Users list their
    sessions and sign out others (`/auth/sessions`); administrators list and end a user's
    sessions (`/admin/users/{id}/sessions`). Lists show a public handle, never the internal
    session ID.
  - **Cleanup job:** deletes sessions a day after they end (with their browser and address),
    set-password links 7 days after use or expiry, and stale sign-in throttles.
  - **Blackbox mode** now drains requests for up to 30 seconds on Ctrl+C, like the service.
- Logging and observability (backend):
  - **One shape:** Uvicorn's and SQLAlchemy's log records go through the same JSON format as
    the app's own.
  - **Access lines:** an `http_request` line per API request, with the route template (never the
    raw URL), status, duration and signed-in `user_id`. Uvicorn's own access log is replaced.
  - **Log file:** `APP_LOG_DIR` also writes JSON logs to a size-rotated file. The Windows server
    template sets it to `logs`, so blackbox mode keeps logs after the window closes.
  - **Browser errors:** `POST /client-errors` writes browser crash reports to the server log.
  - **Log viewer:** `GET /admin/logs` (SUPER_ADMIN) reads the end of the log file back, filtered
    by level, text or request ID.
- An example app feature, **Requests** (`backend/app/features/requests`, `CONTRACT.md` §9a):
  - users submit and cancel requests; administrators approve or reject others' requests, never
    their own;
  - decisions are race-safe, audited and emailed, and the feature adds dashboard cards;
  - migration `8a9c735f1aa4` creates the `requests` table;
  - it shows where an app's own code goes. `backend/app/features/requests/README.md` explains
    how to delete it.
  - Platform dashboard tests now ignore cards contributed by app features.
- Display preferences on the account (`preferences` on the current user, `PUT /auth/preferences`):
  theme, accent palette or custom colour, and layout. They follow the user between devices
  (migration `88cfe32031ee` adds `auth_users.preferences`).
- Design and user experience (frontend):
  - **Personalize** (top bar): theme, the brand colour or six curated accent palettes, or a
    custom colour. Custom colours are adjusted automatically to meet WCAG AA contrast in both
    themes, and the panel says when they were.
  - **Layout:** an optional top-navigation layout alongside the default sidebar.
  - **Tokens:** motion (standard 200 ms, enter 300 ms, exit 200 ms; reduced motion respected)
    and surface/spacing presets.
  - **Data layer:** TanStack Query replaces the hand-written loading and paging code. Each
    signed-in user gets a fresh cache, and HTTP errors are not retried.
  - **Large lists:** a virtualised `DataTable` option (TanStack Virtual), shown in the `/dev/ui`
    gallery.
  - **Smaller first load:** routes and heavy libraries load on demand; the main chunk went from
    546 kB to 73 kB.
  - **What's new:** a viewer for the app's `CHANGELOG.md` with a once-per-version badge.
  - **Help:** searchable pages at `/help`, with administrator and module topics shown only where
    they apply.
  - **New dependencies (MIT):** `@tanstack/react-query`, `@tanstack/react-virtual` and
    `react-markdown`.
- Observability, adapted from CATHERINE's monitoring (backend; see
  `docs/adr/observability.md` and `CONTRACT.md` §6.4–6.6):
  - **Metrics** (`GET /admin/metrics`): golden signals for 5 and 60 minutes with Apdex, per-minute
    traffic, runtime (memory, CPU, threads, garbage collection, connection pool, worker threads)
    and its history. Monitoring and telemetry requests are not counted.
  - **Dependency health:** checks run in their own thread pool with timeouts; `Database` is
    built in, the email module adds `Mail server` (connects without signing in), and modules or
    features add their own with `Registrar.add_health_check`. `POST /admin/metrics/health-checks`
    runs them now.
  - **Alerts:** a `monitor` job evaluates error rate, latency, Apdex, memory, connection pool,
    dependency, failing-job and stale-backup rules every `APP_MONITOR_INTERVAL_SECONDS`. Alerts
    open, escalate and resolve on their own, are listed at `GET /admin/alerts` and can be
    acknowledged (audited). With `APP_ALERT_EMAILS` and the email module, each change is emailed
    once. Migration `9421288ee4ca` adds `ops_alerts`.
  - **Web Vitals:** `POST /client-metrics` (public, rate limited) collects LCP, INP, CLS, FCP and
    TTFB per page pattern; the 75th percentile and rating are part of the metrics.
  - **Server log:** list the log files, export a time range as CSV or JSON Lines, delete old
    rotated files after typing `DELETE`, and follow the log live over Server-Sent Events (with a
    5-minute reconnect; IIS needs ARR's response buffer threshold at 0, otherwise the page polls).
    Exports and purges are audited.
  - **Log redaction:** secret-like keys, bearer and basic credentials, JSON Web Tokens, password
    assignments and cookie headers are scrubbed from every log line.
  - **Audit module:** `SUPER_ADMIN` can export the filtered trail as CSV or Excel (up to 100,000
    rows) and delete events before a date after typing `DELETE`; both are audited.
  - Exports neutralise spreadsheet formulas in user-supplied text.
  - Browser reports (`/client-errors`, `/client-metrics`) have their own per-client allowance,
    `APP_TELEMETRY_RATE_PER_MINUTE` (120), so users behind one proxy cannot use up the limit for
    password changes. The live log stream is left out of route timings and slow-request warnings.
  - New settings: `APP_APDEX_THRESHOLD_MS`, `APP_MONITOR_INTERVAL_SECONDS`, `APP_ALERT_EMAILS`,
    `APP_ALERT_MEMORY_MB` and `APP_TELEMETRY_RATE_PER_MINUTE`.
  - **New dependencies:** `psutil` (BSD-3-Clause) and `openpyxl` (MIT).
- Design v2, the "cosmic" look (frontend; see `docs/design-language.md`):
  - **Dark by default:** deep navy background (`#0F1126`), sky-blue primary (`#75C0FF`) with navy
    text, comet gold (`#DBBA67`) for borders, badges and icons only, never text. Light mode stays
    available; new accounts start dark, and the first paint is dark too.
  - **Re-branding in one file:** `frontend/src/app/brand.css` holds the colour sets and the top-bar
    gradient.
  - **Gradients** only on the top bar, sign-in and Home glows, primary buttons, sidebar tiles and
    the active tab or navigation item.
  - **Fonts:** Plus Jakarta Sans for headings, Inter for text, Geist Mono for code, self-hosted
    under the SIL Open Font License (`@fontsource-variable/inter` removed).
  - **Full-width pages** up to 1920 px; narrow forms and articles get a side panel on wide
    screens (password rules, request summary and timeline, more help topics).
  - **Pill tabs** with icons, a sliding indicator (still under reduced motion) and full keyboard
    support; they scroll sideways on phones.
  - **What's new** is a release timeline: grouped by year and month with search, a page per
    release (`/whats-new/<version>`) with Older and Newer, "New since your last visit" and a
    phone layout. `APP_CHANGELOG_FILE` lets a build show a different changelog (used by e2e).
  - Contrast tests cover both palettes and the top bar; new Playwright checks cover fonts under
    the CSP, gradients, tabs, page widths and the timeline.
- Observability screens (frontend) for the observability API above, in System health
  (`SUPER_ADMIN`; `docs/frontend-design-system.md`, Operations pages):
  - **Overview:** golden signals for the last 5 minutes with the hour beneath and an Apdex rating,
    an open-alerts banner linking to the new **Alerts** tab, and dependencies with **Check now**.
    Metrics refresh every 15 s while the page is visible.
  - **Alerts** tab (`?tab=alerts`, the alert email's link): open or all alerts, Acknowledge, and
    who gets alert emails.
  - **Performance:** charts of the last hour's traffic, latency, memory, CPU and connections, with
    a summary sentence each; runtime facts; Web Vitals per page.
  - **Logs:** **Live** view over Server-Sent Events with Pause, falling back to polling every 5 s
    when a proxy buffers the stream; **Export** of a time range as CSV or JSON Lines.
  - **Retention** tab: log files, and a three-step delete (cut-off, review with optional export,
    type `DELETE`) for old log files and, with the audit module, old audit events. Modules add
    their own panel with `FrontendModule.retention`; the flow is the reusable `PurgeFlow`.
  - Charts can draw a series in a status colour (`tone`), and category labels no longer rotate.
- Web Vitals collection: every page, the sign-in page included, reports LCP, INP, CLS, FCP and
  TTFB per route pattern (`/requests/:id`, never IDs) with `sendBeacon` when the page is hidden.
  Off in unit tests. **New dependency:** `web-vitals` (Apache-2.0).
- Page error boundaries now also cover the sign-in and set-password pages, which sit outside the
  app shell: a crash shows the 500 page with its reference and **Try again** in the sign-in frame.
- Optional public landing page at `/welcome`, off by default. An app switches it on with `LANDING`
  in `src/app/brand.ts` (headline, text, tiles and, optionally, the latest release from
  `CHANGELOG.md`). Signed-out visits to `/` and deliberate sign-outs then land there; deep links
  still go to sign-in and back, and signed-in visitors go to Home. Frontend only: nothing behind
  sign-in becomes public. `buildRoutes()` now takes the landing config as a third argument.

### Fixed (design and user experience)

- After a sign-out, the next person to sign in on that browser was sent to the page the previous
  user had been on. A deliberate sign-out now forgets the page. When a session expires, the page
  is remembered only for that same user; anyone else starts at Home.

- The test that every non-public API route requires sign-in checked nothing. In this FastAPI
  version included routers are nested, so it saw no API routes. It now walks nested routers, and
  enables every optional module so their routes are checked too. The documented public list now
  includes the password-link and client-error endpoints, which are public on purpose.

- Return-to after sign-in accepted `/\evil.example` and paths with a tab, which browsers treat
  as another site. Only same-origin paths are now accepted.

### Security

- Hardening, with concepts from the CATHERINE reference reimplemented for FastAPI:
  - **Startup guard:** production refuses to start with insecure cookies, rate limiting or
    lockout turned off, an in-memory database, or a non-HTTPS `APP_PUBLIC_URL`. It lists every
    problem.
  - **Request limits:** 413 for bodies over `APP_MAX_BODY_BYTES`, including chunked ones, and 414
    for URLs over `APP_MAX_URL_LENGTH`, before any parsing.
  - **Rate limiting:** an in-memory sliding window per client for the API (300/min; only
    `/health/live` is exempt), with stricter limits on sign-in (10/min per client, 5/min per
    username and network) and on refresh, password change and link endpoints. Responses carry
    `RateLimit-*` and `Retry-After`. Client addresses forwarded by IIS ARR as `ip:port` are
    normalised, and IPv6 clients are grouped per /64.
  - **Progressive lockout** per username and client network:
    - locks of 1, 2, 4, … minutes, up to 30;
    - after 5 cycles an administrator must unlock that username (`requiresUnlock`);
    - unknown names are throttled and admin-locked the same way, so locks reveal nothing;
    - a timed lock from one network does not lock the user out from another;
    - `python -m app.manage unlock --username <name>` is the emergency recovery when every
      administrator is locked out.
  - **Input:** names and email addresses with control characters are refused (422, detail type
    `control_characters`), and the user form shows this on the affected field.
  - **Headers:** a strict Content-Security-Policy on every response (no inline script or style,
    no external hosts), and HSTS in production.
  - **One-time set-password links:** when email is enabled, administrators can email a link
    instead of typing a temporary password, for new accounts and resets.
    - The token is in the URL fragment, only a hash is stored, and it expires after 24 hours.
    - New endpoints `/auth/password-link/inspect` and `/complete`, and a `/set-password` page.
  - **Tests:** a dedicated test file for the request-level hardening, plus lockout and
    password-link tests.

### Changed (operations)

- Migration `ddae3a802dd4` adds the `app_state` table and the `user_agent` and `ip_address`
  columns on `auth_sessions`. Sessions opened before the upgrade show no browser or address.
- `current_user`, and so every route that requires a signed-in user (including module and
  feature routes), now refuses non-administrators with 503 `MAINTENANCE` while maintenance mode
  is on.
- Background jobs report to `app.state.ops.jobs`. Use `app.platform.ops.periodic.periodic_lifespan`
  for new periodic jobs; the audit retention job now does.
- The test settings turn backups off by default (`backup_enabled=False`).

### Changed (security hardening)

- `AUTH_LOCKOUT_MINUTES` now sets the *first* lock of a doubling sequence (default 1, was 15).
  Existing `.env` files that keep 15 now start at 15 minutes and cap at `AUTH_LOCKOUT_MAX_MINUTES`;
  set it to 1 on existing servers.
- The `failed_login_count` user column is replaced by the `auth_login_throttles` table. The
  migration adds `lock_requires_admin`; existing accounts start unlocked, and locks that were active
  before the upgrade are lifted.
- Create/reset user requests take `temporaryPassword` *or* the link flag, exactly one.
- Tests use a file-based SQLite database per app. Module background jobs had been interleaving
  with requests on the shared in-memory connection, causing rare 401s in tests only.

### Changed

- Sign-in and the pages around it (set password, forced password change, maintenance, startup and
  standalone errors) use a split layout adapted from DIANA's: a brand panel (`brand-panel`: the top
  bar's gradient with stars, glows and orbit rings; the app icon, name, tagline and footer) beside
  a form column of `clamp(26rem, 30vw, 36rem)`, about 70/30 on desktops, stacked on phones.
  Password tips move under the form. The tagline and footer are app-owned: `AUTH_PANEL` in
  `frontend/src/app/brand.ts`, provided through `AuthPanelContext`.
- **Breaking for apps:** the sign-in tiles are gone. `SIGN_IN_TILES`, `SignInPage`'s `tiles` prop,
  `AuthLayout`'s `tiles` prop and the `AuthTile` type are removed; landing tiles are typed
  `LandingTile` (`platform/landing/landing.ts`) and written inline in `LANDING`.
- Sidebar tiles follow the personal accent: the active entry in every section uses the accent's
  solid tile, and inactive Administration tiles use a calm companion of the accent (the brand
  lavender when no accent is set).
- Compact density now tightens rows, cells, controls, cards, sidebar entries, tabs and section
  gaps (it only reached table rows before), keeping targets at least 24 px.
- The landing page at `/welcome` is on by default, with neutral sample content in `LANDING`
  (`frontend/src/app/brand.ts`). A signed-out `/` and a deliberate sign-out now land there. Set
  `LANDING = null` to go straight to sign-in as before. `SessionExpiryWarning` gains `extendable`,
  `endsAt`, `onDismiss`, `pending` and `error`, and is now wired into the app. The sample landing
  page shows the latest release's highlights (`showWhatsNew: true`).
- `BrandMark` shows the app icon from `public/brand-mark.svg` instead of the app's initials.
- The top bar follows the personal accent: the bar keeps the brand navy start and middle, and its
  far end becomes a dark shade of the Personalize accent (corrected so white text keeps at least
  4.5:1); with Brand it keeps the brand stops.
- **Breaking (frontend kit), redesign to `docs/design-language.md`:**
  - **Look:** calm neutral surfaces with hairlines, a near-black dark mode, a 6/8/12/16/24px
    radius scale, and one floating shadow.
  - **Shell:** a single 56px top bar and a monochrome sidebar.
  - **Pages:**
    - sign-in redesigned as a centered frosted card with bento tiles from `src/app/brand.ts`;
    - user forms in centered dialogs;
    - row actions that fold into "More";
    - tabs without scrollbars;
    - a "Comfortable"/"Compact" density setting (`preferences.density`).
  - **Removed props:** `Button` `inverse`, `BrandMark` `variant`, `IconTile` `solid`,
    `PageHeader` `icon`/`tint`, `IconButton` `tooltipAlign` and `NavItem` `accent`. Apps using
    them drop the prop. Section colours are gone by design.
- Logging and observability (frontend):
  - **Error references:** failed requests show their request ID with a copy button.
  - **Browser errors:** reported to `POST /client-errors`, de-duplicated and capped, with the path
    stripped of query and fragment.
  - **Logs tab:** System Health shows the server log, filtered by level, text or request ID, and
    the Errors tab links to it.
- Housekeeping before the template is adopted:
  - the app's `CHANGELOG.md` ships user-facing notes written from the template's real history, so
    "What's new" has content to show; a new app replaces them with its own (`docs/RELEASING.md`);
  - `tools/check_sizes.py` warns, in CI and locally, about files over about 400 lines and
    Python functions over about 50, without failing the build;
  - sign-in throttling moved from `auth/service.py` to `auth/throttle.py`, and `create_app`
    was split into helpers;
  - the status in `IDENTITY.md`, `PLAN.md` and the `andromeda-platform` skill is up to date.
- Visual refresh of the design system for a livelier, DIANA-like feel with Andromeda's colours:
  - a navy-to-blue gradient top bar;
  - sidebar icons in tinted tiles, with an accent per section and collapsible sections;
  - layered shadows and rounder cards;
  - Inter, self-hosted;
  - moderate CSS motion that respects reduced-motion;
  - a split sign-in page and more visual error pages;
  - a dashboard home page with a greeting, stat cards and quick links.

- The account menu (change password, sign out) is a dropdown in the top bar, and users who open
  a page above their role see the shared 403 page.
- `.gitignore` ignores only runtime `data/` and `logs/` folders, so source folders with those
  names are tracked.

### Fixed

- Platform tests no longer depend on the Requests example: user deletion with a feature reference
  uses a test-only reference, and the access-log test uses a platform route, so removing the
  example keeps the suite green. The Requests deletion case moved to the feature's own tests.
- The What's new test reads the made-up changelog fixture, not the app's `CHANGELOG.md`, which a
  new app starts empty.
- The What's new change event and the e2e screenshot theme key use the app's storage prefix
  instead of a hard-coded `andromeda:`; the screenshots skip the Requests pages when the example
  was removed.
- The Requests README now says to bring the database to the latest revision before generating
  the drop-table migration.
- Serialize account-management writes on SQLite, which does not enforce `SELECT FOR UPDATE`, and
  lock the target account when checking administrator scope.
- Prevent a late identity refresh from restoring or signing out the wrong session.

## [0.2.0] - 2026-11-19

### Added

- Local authentication: Argon2id passwords, a short-lived JWT access cookie, a rotating refresh
  cookie stored hashed, a session-bound CSRF token, idle and absolute session limits, account
  lockout, forced password change and `SUPER_ADMIN` > `ADMIN` > `USER` role checks.
- `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me` and `/auth/password`; `/meta` now
  includes the CSRF cookie and header names.
- Alembic migrations with one central history, SQLite batch mode, and offline Oracle SQL pinned to
  Oracle 19 by default (`-x oracle_version=23` for native booleans).
- `python -m app.manage create-superadmin` to create the first administrator.
- A test that fails when an API route outside the public list does not require sign-in.
- Frontend sign-in page, route guard (returns to the requested page after sign-in), forced and
  voluntary password change, and an account menu with sign-out.
- The API client sends the CSRF header on unsafe requests and, on an expired access token,
  refreshes once for all concurrent requests and retries them.

### Security

- Per-IP rate limiting is not implemented; rely on a reverse proxy for now.

## [0.1.0] - 2026-11-19

### Added

- Project identity, architecture, API contract and a tool-neutral `AGENTS.md` entry point.
- Agent team in `.claude/` (11 agents, 17 skills) with curated lessons in `LESSONS.md`.
- Backend platform on FastAPI: settings, response envelope, error handling, request IDs,
  security headers, synchronous SQLAlchemy database, optional-module registration, and the
  `/health/live`, `/health/ready` and `/meta` routes.
- Frontend shell in React and strict TypeScript, with API types generated from OpenAPI and ESLint
  layer-boundary rules.
- GitHub Actions CI running backend and frontend checks.
- Separate app and template versions; `/meta` reports both as `version` and `platformVersion`.
