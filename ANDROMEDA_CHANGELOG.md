# Andromeda changelog

Changes to the Andromeda template itself. Apps built from Andromeda record their own changes in
`CHANGELOG.md` and never edit this file, so template updates merge without conflicts.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). Release tags are `andromeda-vX.Y.Z`. See
[docs/RELEASING.md](docs/RELEASING.md).

## [Unreleased]

### Added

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
- Opt-in backend hosting of the built frontend through `APP_STATIC_DIR`. API paths keep the JSON
  404, dotfiles and path traversal are refused, and hashed assets are cached as immutable.
- `create-superadmin --if-no-users`, which exits without prompting once any account exists.

### Fixed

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
