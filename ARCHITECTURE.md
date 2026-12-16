# Andromeda Architecture

This document turns [IDENTITY.md](IDENTITY.md)'s principles into boundaries and a proposed
repository layout. It describes the intended architecture; it is not evidence that the code has
been implemented yet.

## 1. Architecture goals

- Keep shared platform code independent from optional modules and application-specific features.
- Keep each optional module removable, testable, and disabled without starting its routes or jobs.
- Keep the backend/frontend API contract explicit and verifiable.
- Use one synchronous SQLAlchemy persistence path by default, including Oracle thick-mode use cases.
- Make a new app's branding and deployment identity configurable without editing shared code.
- Prefer explicit registration and ordinary Python/React patterns over runtime discovery or a
  generic plugin framework.

## 2. Repository layout

```text
/
├── IDENTITY.md
├── ARCHITECTURE.md
├── CONTRACT.md
├── PLAN.md
├── backend/
│   ├── app/
│   │   ├── main.py                 # create_app; explicit platform + module registration
│   │   ├── platform/               # shared runtime; no imports from modules/features
│   │   ├── modules/                # optional backend module packages
│   │   ├── features/               # app-specific code, added after creating an app
│   │   └── migrations/             # central Alembic environment and revision chain
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   ├── security/
│   │   ├── reliability/
│   │   └── architecture/
│   ├── pyproject.toml
│   └── alembic.ini
├── frontend/
│   ├── src/
│   │   ├── platform/               # app shell, auth/session, shared UI and API client
│   │   ├── modules/                # optional module routes, APIs, hooks and views
│   │   ├── features/               # app-specific routes, APIs, hooks and views
│   │   └── app/                    # providers, route assembly, bootstrap
│   └── package.json
├── deploy/                         # Windows/IIS and Docker/Linux deployment assets
├── docs/
│   ├── adr/
│   └── modules/
└── .claude/                        # team charter, agents, skills, project profile template
```

`platform/`, `modules/`, and `features/` are architectural boundaries, not promises that every
subfolder needs a layer. Add files when a real responsibility needs them.

## 3. Dependency direction

Allowed dependency direction:

```text
backend features ───────┐
                        ├──> backend platform
backend modules ────────┘

frontend features ──────┐
                        ├──> frontend platform
frontend modules ───────┘
```

- Platform code must not import optional modules or app features.
- Modules may depend on the platform and only on other modules explicitly declared as
  prerequisites.
- App features may depend on the platform and enabled modules.
- Backend modules and frontend modules with the same name are one capability, but each side owns
  its own implementation and tests.
- No layer may import a DIANA or CATHERINE reference tree at runtime.
- Enforce these rules in CI with Python import-linter and ESLint restrictions; keep the rules
  narrow enough to explain when a failure occurs.

Within the backend, use **router → service → repository → model**. Routers handle HTTP declaration
and dependency injection; services contain business orchestration; repositories own ORM access;
SQLAlchemy models describe persisted data. Pydantic request/response schemas are separate from
database models.

Within the frontend (TypeScript), use **API client → hook → view** (`*.api.ts` → `*.hook.ts` →
`*.view.tsx`). API modules make typed requests through the generated OpenAPI types, hooks own view
state and interactions, and views render props/state. Views do not call HTTP clients directly.
`src/app/` is the composition root and the only place that imports platform, modules and features
together.

## 4. Startup and module registration

Use explicit registration in one application factory. Do not scan packages or import every module
to discover plugins.

Each optional backend module exposes a small registration function that receives the app and
validated module settings. It may attach its router and lifespan resources. The application
factory calls it only when the module is enabled. Startup resources must have paired shutdown
cleanup.

```text
read base settings
  -> validate enabled-module names
  -> load settings for enabled modules only
  -> create app and platform middleware
  -> register enabled module routers/resources
  -> register app feature routers
```

- An unknown module name is a startup error, not silently ignored.
- A disabled module registers no routes, starts no task, opens no external connection, and does not
  require its secrets or settings.
- Missing or invalid settings for an enabled module fail startup with an actionable error.
- Frontend navigation/routes are composed from a generated public capability list. Hiding a link
  is only UX; backend authorization remains authoritative.
- Default module list is empty. The sample workflow is an explicit example feature/module, not
  secretly enabled platform behavior.
- Providers: the platform defines an interface and a do-nothing default, and an enabled module
  may supply the implementation through the registrar. The first provider is the audit trail:
  platform code records `AuditEvent`s through `AuditRecorder` in the caller's transaction, and the
  `audit` module registers a database-backed recorder (`Registrar.set_audit_recorder`). Two
  modules providing the same provider is a startup error.
- Upload size: the platform's `APP_MAX_BODY_BYTES` applies to every API request, but a module may
  allow a larger body under its own path prefix (`Registrar.allow_body_size`). Only enabled
  modules register an allowance, so with no upload module the normal limit applies everywhere.
- Features describe what a module may offer without depending on it. For example,
  `Registrar.add_spreadsheet_import` records an import, which the `spreadsheet_import` module
  exposes only when enabled. In the frontend, `useModuleEnabled(name)` lets a feature show an
  entry point only for enabled modules.
- `openapi.json` is exported with every catalog module enabled, so the frontend has types for
  all module APIs and shows only the modules `/api/v1/meta` reports as enabled.

## 5. Settings and deployment identity

Use one typed settings object for platform-wide values and one settings class per optional module.
Keep environment names namespaced (for example `APP_`, `AUTH_`, `EMAIL_`, `WORKFLOW_`). Parse
module settings only when that module is enabled. Commit safe examples, never actual secrets.
Settings load from the environment, then `secrets/app.env`, then `.env`. Earlier sources win,
so secrets kept in `secrets/app.env` override `.env`, which can then stay non-secret. Module
settings classes should use `app.platform.settings.ENV_FILES` for the same behavior.

Outbound TLS trust is a platform setting. `APP_CA_BUNDLE` names a PEM CA bundle, such as a
corporate root in `certs/ca.cer`; when it is unset, the system trust store is used.
`APP_TLS_VERIFY=false` is refused in production. Integrations obtain verification from
`app.platform.tls` (`verify_option`, `ssl_context`) rather than configuring their own.

Each generated app gets its own values for:

- app name and short name;
- cookie names and cookie path;
- service/process name and port;
- log directory and structured-log application field;
- cache key prefix;
- database name/schema/table prefix where supported.

These are isolation aids, not authorization controls. Separate databases/schemas and OS/service
permissions remain the stronger isolation boundary. Do not promise arbitrary SQL table-prefixing
unless it is implemented and tested for every supported database.

`APP_STATIC_DIR` is empty by default in platform settings. The Windows deploy kit sets it to
`static` for new installations so one backend process serves the frontend and API; IIS terminates
HTTPS and proxies both. The kit follows DIANA's one-folder layout:

- `web.config` sits beside the scripts, and IIS points at the release folder;
- the folder runs in a CMD window (`setup.bat`/`run.bat`) or as a WinSW service (`service.bat`);
- IIS static-file serving is disabled, so the backend alone serves `static\`;
- server state is kept out of every release: `.env` holds settings, `secrets\app.env` holds
  generated or prompted secrets, and `certs\` holds the corporate CA.

See `docs/windows-iis-deployment.md`.

## 6. Database and migrations

- Use synchronous SQLAlchemy sessions injected per request. Repositories own queries; transaction
  boundaries are explicit and tested.
- Do not create a second async database engine by default. Async HTTP calls may use async clients
  independently of database access. Synchronous database calls must not block an async route's
  event loop: use synchronous route/service execution or offload the whole database unit of work.
  Do not share sessions across concurrent tasks or move an active session across threads.
- SQLite is the local development/test backend and the portable default for small deployments.
  Oracle and PostgreSQL are optional backends selected at process startup through
  `APP_DATABASE_URL`; driver mode and Oracle thick-mode initialization are process-wide
  deployment settings, not per-request switches. See `docs/database.md`.
- Every SQLite connection checks foreign keys, as Oracle and PostgreSQL do, and SQLite files use
  write-ahead logging so readers do not wait for a writer. Migrations switch foreign-key checks off
  for their own connection because SQLite batch migrations copy and drop tables.
- Connection pools are sized by `APP_DB_*` settings, with DIANA's production values as defaults
  (10 connections, no overflow, 30-second wait, 30-minute recycle, pre-ping). A request that
  cannot get a connection, or finds the database unreachable, gets 503 `DATABASE_UNAVAILABLE`;
  other database errors remain 500s.
- A second database the app only reads (another system's tables) gets its own `Database` with
  `read_only=True` and its own small pool, so it cannot write or starve the main pool.
- A central Alembic environment owns a single ordered revision history. Module migrations are
  included in that history and identified by module in their revision metadata.
- Enabling a module in a deployed app requires applying its migrations before serving requests.
  Disabling a module does not automatically drop its tables. Module removal is a deliberate,
  reviewed schema/data migration, never a side effect of a settings toggle.
- For Oracle production, generate reviewable SQL, test it against the supported Oracle version, and
  document the DBA apply/rollback procedure. Do not assume SQLite tests prove Oracle behavior.
- Do not expose production credentials in logs, settings endpoints, health checks, or exception
  responses.

## 7. API contract

- `CONTRACT.md` defines stable shared conventions: API prefix/version, success envelope, error
  shape, authentication/CSRF behavior, pagination, request IDs, and compatibility policy.
- FastAPI request and response schemas generate OpenAPI. Every route declares a response model and
  status codes; clients consume generated frontend types rather than hand-maintained duplicates.
- Modules own their endpoint details, but must follow the shared contract.
- Contract changes require updating `CONTRACT.md`, generated types, backend tests, frontend tests,
  and relevant module documentation in the same change.
- Authentication and permissions are checked on the server. Client-side route guards only improve
  navigation UX.

## 8. Security and reliability boundaries

- Platform owns authentication/session primitives, CSRF, authorization dependencies, rate limits,
  security headers, request IDs, body limits, error handling, audit plumbing, readiness, and
  graceful shutdown.
- Modules own the security rules specific to their capability (for example, attachment content
  validation or workflow transition authorization), using platform primitives.
- Passwords use Argon2. No plaintext or legacy reversible-encryption password mode is permitted.
- Secrets are injected at runtime. Never commit `.env`, private keys, production certificates,
  employee data, database files, or real integration payloads.
- External integrations have explicit timeouts, bounded retries where safe, and clear failure
  behavior. Writes that may be retried need an idempotency strategy.
- Audit events record actor, action, target, time, outcome, and request ID while avoiding secrets
  and unnecessary personal data.

## 9. Testing and enforcement

GitHub Actions should run focused checks for the changed layer, then the required repository checks:

- backend: Ruff, type checking, import boundaries, unit/integration/security/reliability tests;
- frontend: ESLint, unit/component/contract tests, production build;
- database: SQLite migration-from-empty and migration-upgrade tests; Oracle integration tests in a
  controlled environment when Oracle support changes;
- module matrix: each module's disabled behavior and enabled behavior;
- repository hygiene: secret scan, dependency audit, and generated-file/lockfile consistency.

Every new route covers success and applicable authentication, authorization, validation failure,
response shape, request ID, and relevant security cases. Tests use synthetic data and hermetic
adapters, never production services.

File/function line counts are review prompts, not architecture by themselves. Split code when
responsibilities or reasons to change differ; do not extract tiny helpers just to satisfy a number.
`tools/check_sizes.py` (run in CI, never failing) lists files over about 400 lines and Python
functions over about 50.

## 10. Template update flow

Each app is created from the Andromeda template and records the upstream template version. The
app's `template` Git remote is the source for platform fixes. Keep app-specific changes in
`features/`, app configuration, and app documentation; avoid modifying `platform/` in generated
apps. When an app needs a shared fix, implement it upstream first, release a template version, then
merge that version into the app and resolve any intentional conflicts.

`tools/new_app.py` prepares a fresh clone (app name, short name, empty app changelog, optional
removal of the example feature) and renames `origin` to `template`; `docs/GETTING_STARTED.md`
describes the merge and the conflicts to expect. The flow was proven locally with throwaway sample
apps, with and without the example feature: a template change merged without conflicts and every
check passed. Git does not automatically isolate a folder just because it is named `platform/`;
conflicts appear when the template and the app edit neighbouring lines in the same file.

## 11. Decisions still to validate in the skeleton

These are implementation checks, not permission to silently change the intended stack:

1. Confirm sync SQLAlchemy + Oracle thin/thick operation and worker behavior in the supported
   Windows/IIS and Docker/Linux deployments. *Open.*
2. ~~Verify module settings can remain unloaded when a module is off while preserving typed startup
   validation.~~ **Validated** by `backend/tests/unit/test_modules.py`: a disabled module with
   required settings neither loads them nor registers routes; enabled modules with invalid settings
   fail startup without echoing values; unknown, duplicate and missing-prerequisite names fail.
3. Prove the central Alembic revision strategy and Oracle SQL generation with one optional module.
   **Partly validated** by `backend/tests/integration/test_migrations.py`: the platform history
   upgrades SQLite to match the models exactly and downgrades cleanly; offline Oracle SQL targets
   Oracle 19 by default (SMALLINT booleans, TIMESTAMP, identity columns) and native BOOLEAN with
   `-x oracle_version=23`. Still open: a module's revisions in the same history, and running the
   SQL on a real Oracle database.
4. ~~Choose how frontend OpenAPI types are generated and checked into CI.~~ **Decided:** the
   backend exports `backend/openapi.json` (a pytest snapshot test fails when it is stale);
   `openapi-typescript` generates `frontend/src/platform/api/schema.gen.ts` and CI runs it with
   `--check`; `openapi-fetch` makes typed calls. The export enables every catalog module, with
   placeholder settings from `ModuleSpec.contract_env`, so module endpoints are always typed.
5. Prove the `template` remote update workflow with a sample app before promising painless updates.
   *Open.*

Tooling pins: TypeScript 5.9, because openapi-typescript 7.13 requires TypeScript 5 and
typescript-eslint requires below 6.1; revisit when both accept TypeScript 7. React Router 8, which
with other dependencies sets the Node floor to 22.22.2 or 24.15.

Until these checks pass, describe the decisions as intended architecture, not implemented
capabilities.
