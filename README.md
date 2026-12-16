# Andromeda

A secure, modular React + FastAPI starter for internal business web apps. Start a new app from it
and write only the business logic: sign-in, accounts, security, logging, monitoring, the app shell
and the design system are already there.

> **Status: pre-alpha.** What is built and verified, and what is not yet, is listed in
> [IDENTITY.md](IDENTITY.md#status).

## What you get

| Area | Included |
| --- | --- |
| Sign-in and accounts | Local accounts with Argon2 passwords, cookie sessions with refresh rotation and CSRF, roles (`SUPER_ADMIN`, `ADMIN`, `USER`), forced password change, emailed set-password links, progressive lockout, signed-in devices, session-expiry warning and cross-tab sign-out |
| Administration | User management with filters, bulk actions, delete or anonymise, CSV/Excel export |
| Protection | Strict security headers and CSP, rate limits, request size limits, a production startup guard |
| Operations | Structured JSON logs with request IDs, an access log, System Health (traffic, errors, timings, alerts, live log), maintenance mode, SQLite backups, graceful restarts |
| Frontend | React 19, TypeScript, Tailwind CSS v4 design system with light and dark themes, per-user Personalize (accent colour, navigation layout, density), help pages, What's new, an optional public landing page |
| Optional modules | `audit` (audit log), `email` (outbox), `spreadsheet_import` and `calendar` (shared dates), off by default |
| Example feature | "Requests" (submit, approve, reject): a complete, removable example of an app's own code |
| Deployment | A Windows/IIS deployment kit; GitHub Actions CI (backend, frontend and end-to-end checks) |

Stack: FastAPI, Pydantic v2, synchronous SQLAlchemy 2, Alembic, structlog; SQLite by default,
Oracle or PostgreSQL optional (see [docs/database.md](docs/database.md)). React 19, Vite, Tailwind
CSS v4, React Router, TanStack Query; API types generated from the backend's OpenAPI description.

## Start a new app

Requirements: Git, Python 3.12+, [uv](https://docs.astral.sh/uv/), Node.js 22.22+ or 24.15+.

```powershell
git clone <andromeda-repository-url> leave-planner
cd leave-planner
python tools/new_app.py --name "Leave Planner"
```

The script sets the app's name and short name, empties the app changelog, optionally removes the
Requests example, and renames the `origin` remote to `template` so you can pull platform updates
later. [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md) walks through the whole setup: first run,
first administrator, branding, your first feature and template updates.

## Repository layout

| Folder | Contents |
| --- | --- |
| `backend/app/platform/` | The shared core every app gets |
| `backend/app/modules/` | Optional modules, switched on with `APP_MODULES` |
| `backend/app/features/` | The app's own business code (the Requests example lives here) |
| `frontend/src/platform/`, `modules/`, `features/` | The same three layers in the web UI |
| `frontend/src/app/` | The app's branding (`brand.css`, `brand.ts`) and composition |
| `e2e/` | Playwright end-to-end tests |
| `deploy/` | Windows/IIS deployment kit |
| `tools/` | The new-app script and maintenance scripts |
| `docs/` | Guides and architecture decision records (`docs/adr/`) |

The platform never imports modules or features; CI enforces it.

## Everyday commands

The full list is in [AGENTS.md](AGENTS.md#commands). The most used:

| Task | Folder | Command |
| --- | --- | --- |
| Backend dev server | `backend` | `uv run uvicorn app.main:create_app --factory --reload` |
| Frontend dev server | `frontend` | `npm run dev` (proxies `/api` to port 8000) |
| Backend checks | `backend` | `uv run ruff check .` · `uv run lint-imports` · `uv run mypy` · `uv run pytest` |
| Frontend checks | `frontend` | `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` |
| End-to-end tests | `e2e` | `npm test` |
| After an API change | `backend`, then `frontend` | `uv run python -m app.openapi_export`, then `npm run gen:api` |

## Documentation

| Read | For |
| --- | --- |
| [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md) | Creating and running a new app |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layers, boundaries and how modules plug in |
| [CONTRACT.md](CONTRACT.md) | The API between backend and frontend |
| [docs/frontend-design-system.md](docs/frontend-design-system.md) | Components, tokens, branding, adding a feature in the UI |
| [docs/windows-iis-deployment.md](docs/windows-iis-deployment.md) | Deploying on Windows Server behind IIS |
| [docs/deploy-checklist.md](docs/deploy-checklist.md) | Before, during, verify and rollback for Windows/IIS releases |
| [SECURITY.md](SECURITY.md) | Vulnerability reporting, dependency audits and Dependabot |
| [docs/RELEASING.md](docs/RELEASING.md) | Versions, changelogs and tags |
| [IDENTITY.md](IDENTITY.md) | What Andromeda is, its principles and status |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding agents working in this repository |

## Changelogs

- [ANDROMEDA_CHANGELOG.md](ANDROMEDA_CHANGELOG.md): changes to the template. Apps read it after
  pulling template updates.
- [CHANGELOG.md](CHANGELOG.md): the app's own user-facing notes, shown in the app's What's new
  page. In the template it holds sample notes; a new app starts it empty.
