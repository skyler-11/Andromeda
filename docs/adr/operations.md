# Operations (step 2)

- Status: Accepted
- Date: 2026-12-08

## Context

The CATHERINE reference has operational features Andromeda lacked: a shutdown gate, response
timing and per-route percentiles, a health screen, backup and restore, session management. It
lacks maintenance mode, which internal apps need for planned work. As in step 1, the concepts
were reimplemented for FastAPI on Andromeda's single-worker Windows/IIS deployment; no code was
copied. The user chose: all six parts, System Health for SUPER_ADMIN only, maintenance bypass for
ADMIN and SUPER_ADMIN, daily SQLite backups keeping 14, and recording browser and IP per session.

## Decisions

- **No in-app shutdown gate.**
  - **Why:** CATHERINE's 503-while-draining gate exists because Node keeps accepting
    connections while it drains. Uvicorn closes its listener first, waits for requests in
    progress (`--timeout-graceful-shutdown 30`), and only then runs the app's shutdown, so an
    in-app gate would never see a request.
  - **Instead:** both run modes use the 30-second drain (the service already did; blackbox now
    does), background jobs finish their current item, and the frontend shows "Reconnecting…"
    while IIS answers 502.
- **Metrics in memory, per route template.**
  - **Recording:** a pure ASGI middleware records each API request under its route template.
    Included routers are nested in this FastAPI version, so the template is rebuilt from the
    path's leading segments; raw paths would put IDs and personal data in the metrics.
  - **Bounds:** each route keeps its latest 1,000 samples, and unknown HTTP methods share one
    bucket.
  - **Reset:** numbers reset on restart. This suits the single worker; several workers would
    each report their own share.
- **Recent errors keep the exception type, request ID and route only.** Messages can contain
  data. The request ID leads to the full traceback in the server log.
- **One job monitor for every background job.** Platform and module jobs report runs, failures
  and the last error type, so System Health shows a stuck email worker or failing backup.
  `periodic_lifespan` is the standard way to add a periodic job.
- **Maintenance mode in the database, enforced in `current_user`.**
  - **Coverage:** every signed-in route already depends on `current_user`, so module and
    feature routes are covered without changes.
  - **Sign-in:** a non-administrator's sign-in is refused after the password check, before a
    session exists. The public password-link endpoints are closed.
  - **Still open:** `/auth/me`, `/auth/refresh`, `/auth/logout` and `/auth/password` stay open,
    so the frontend knows who is waiting and a pending password change can be finished.
  - **Caching:** the value is cached in memory (exact for one worker) and loaded lazily, so an
    unreachable database at startup does not stop the app. A failed read is retried after 30
    seconds. Changes are serialized so the cache matches the last commit.
- **SQLite backups with the online backup API, platform-level.**
  - **Why the API:** a file copy of a live database can be torn; the backup API is consistent
    while the app runs.
  - **Checks:** each copy is checked with `PRAGMA quick_check`. A restore also requires the
    Alembic table, so an unrelated file cannot replace the database.
  - **Restore:** command line only, with the app stopped, after saving the current database. A
    restore through the web UI would replace the database under the running app and its open
    sessions. Afterwards every session is revoked and unused set-password links are deleted:
    an old backup can predate a revocation, such as a password change after a compromise.
  - **Retention:** it never touches the deploy scripts' pre-migration copies, and it only
    considers files named after this database, so apps sharing a folder are safe.
  - **Concurrency:** names are reserved with an exclusive create and copies use unique temporary
    names, so the CLI and the app can back up at the same moment.
  - **Oracle:** stays a DBA procedure.
- **Sessions are listed by a public handle**, a hash of the session ID: the internal ID is the
  primary key behind refresh tokens and is not needed by the browser. Browser and IP are personal
  data and are deleted a day after the session ends.

## Consequences and limits

- Metrics, recent errors and job status are per process and lost on restart; long-term
  monitoring needs an external system.
- Backups on the same disk do not protect against disk loss; operators must copy
  `data\backups` elsewhere. Backups also hold session browser and address data until pruned.
- Metric route names use the fixed prefixes the app registers (`/api/v1` and module prefixes),
  never raw path text; at most 500 route keys are kept.
- The session list's "last active" changes on refresh, about every 15 minutes, not on every
  request.
- With more than one worker, maintenance changes and metrics would not be shared. The template
  documents one worker.
