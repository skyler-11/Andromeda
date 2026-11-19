# Andromeda changelog

Changes to the Andromeda template itself. Apps built from Andromeda record their own changes in
`CHANGELOG.md` and never edit this file, so template updates merge without conflicts.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). Release tags are `andromeda-vX.Y.Z`. See
[docs/RELEASING.md](docs/RELEASING.md).

## [Unreleased]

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
