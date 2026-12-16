---
name: andromeda-platform
description: Project index for Andromeda, the React + FastAPI starter for internal business web apps. Load before any work in this repository, by every agent. Defines what Andromeda is and is not, the glossary (platform, module, feature, provider, contract), the boundary rules between platform, modules and app features, the read-only references (CATHERINE, DIANA) and which wins for what, and the sources of truth. Use whenever deciding where code belongs, whether something belongs in the template at all, or how to treat CATHERINE or DIANA code.
---

# Andromeda platform

The human-readable version of these facts is [`IDENTITY.md`](../../../IDENTITY.md) at the
repository root. If this skill and `IDENTITY.md` disagree, investigate and reconcile them.
Code shows current behavior, but a conflict with the intended contract or architecture can be a
bug; do not automatically change the document or the code.

## What you are working on

**Andromeda** is a starter repository for internal business web apps (HR/admin, approvals and
workflows, data entry and reporting, finance, integrations). One developer builds apps from it,
working with this agent team.

**Mission:** start every new internal web app from a production-ready base, so that only the
business logic has to be written. Before adding anything, ask: does this reduce the work of the
next app without making the template harder to understand? If not, it does not belong here.

## Glossary (use these words exactly)

| Term | Meaning | Location |
| --- | --- | --- |
| Platform | Shared core every app gets | Backend `app/platform/`, frontend `src/platform/` |
| Module | Optional capability, off by default, switched on in settings | Backend `app/modules/`, frontend `src/modules/` |
| Feature | An app's own business code; never part of the template | Backend `app/features/`, frontend `src/features/` |
| Provider | Swappable implementation behind one interface | Inside the platform or module that defines the interface |
| Contract | The API between backend and frontend | `CONTRACT.md` and FastAPI's OpenAPI output |
| ADR | Architecture decision record | `docs/adr/` |

## Boundary rules (decide where code goes)

1. **Platform imports nothing from modules or features.** Modules may import the platform.
   Features may import the platform and enabled modules. Never the reverse.
2. A module plugs in only through registration points: router, startup/shutdown task, menu entry,
   settings class, provider.
3. Keep module code, settings, tests and documentation together where practical. Migrations use
   the central Alembic history; disabling a module never drops its data. Removal requires reviewing
   registrations, shared dependencies and an explicit schema/data migration.
4. A switched-off module registers no routes, starts no jobs and loads no settings.
5. Outside systems (login, email, storage, scheduler, cache) are reached only through a provider.
6. Business rules of a specific app are **features**. If you are writing domain logic in
   `platform/` or `modules/`, stop: it belongs in an app, not the template.

## Stack facts

- Frontend: TypeScript (strict), React 19, Vite, Tailwind CSS v4, React Router 8. Layers:
  `*.api.ts` → `*.hook.ts` → `*.view.tsx`. API types are generated from the backend's OpenAPI
  schema, never hand-written duplicates.
- Backend: FastAPI, Pydantic v2, SQLAlchemy 2 **synchronous by default**, Alembic, structlog.
  Layers: router → service → repository → model. Do not introduce async database sessions by
  default. Keep blocking database work off the event loop, with session lifetime and transaction
  confined to one execution context.
- Database: SQLite by default (foreign keys checked, WAL); Oracle (thin or thick mode) or
  PostgreSQL optional. Pools come from `APP_DB_*` settings; outages answer 503
  `DATABASE_UNAVAILABLE`. Run the backend suite on PostgreSQL with `ANDROMEDA_TEST_POSTGRES_URL`;
  SQLite tests do not prove Oracle behavior. Production Oracle schema
  changes require reviewable SQL and a DBA procedure. Validate Alembic SQL generation before
  relying on it; use reviewed DBA scripts when generation is unsuitable.
- Cache: in-memory by default; Redis for multi-worker.
- Deploy: Windows/IIS service kit, plus Docker/Linux. CI: GitHub Actions.
- Roles: `SUPER_ADMIN`, `ADMIN`, `USER` (strings).
- Branding: neutral. Configure per-app names, cookie names, log folders and cache prefixes for
  isolation. Table-prefix support remains a design to validate, not an implemented guarantee.

## Quality rules

- About 400 lines per file and 50 per function are review prompts, not hard limits. Split by
  responsibility when it improves clarity.
- Comments explain *why*. Dates, task numbers and "restored per ruling" notes go to commits,
  the changelog or ADRs, never into code.
- Text for errors, responses and log messages lives in constants modules, not inline literals.
- Add an interface only where two implementations exist or are likely.
- Test each route's applicable success, authentication, authorization, validation, response
  envelope, request ID and security behavior. Public or unconstrained routes do not need artificial
  401/403/422 cases. Test every optional module enabled and disabled.

## Read-only references

Both are outside this repository. **Never write to them.** Read them for proven solutions, then
rewrite into Andromeda's structure. Never import their domain code, branding or history comments.

| Reference | Location | Trust it for |
| --- | --- | --- |
| CATHERINE 1.0.0-dev.48 | External read-only source; current local path belongs in the private project profile, not this reusable template | Frontend structure and components, design system, admin/support page designs, platform feature designs (refresh rotation, single-flight cache, shutdown gate, alerts, backup/purge, integrity) |
| DIANA (NTENDA), production | External read-only source; current local path belongs in the private project profile, not this reusable template | FastAPI layering, middleware order, CSRF/JWT/lockout, error envelope, Oracle thick-mode lessons, Windows deploy kit, agent team |

Use DIANA as backend prior art and CATHERINE as frontend prior art, not as automatic authorities.
Check each choice against Andromeda's architecture, current evidence and tests. Do not include
Node-specific runtime components such as Express, Mira or `pkg` in the FastAPI backend; their
underlying designs may be useful.

Historical reference notes flag risks including legacy password modes, trusted client identity
headers, administrator privilege changes, rate limiting, backup races and log injection. Treat
these as review leads, not verified claims about the current state of either reference.

## Sources of truth, in order

Code and tests establish current behavior; the contract and architecture express intended behavior.
When they disagree, investigate and report the discrepancy rather than assuming either is correct.
Only `architect` or `backend-developer` may change the API contract; reconcile relevant ADRs,
`IDENTITY.md`, `ARCHITECTURE.md` and this skill when decisions change.

## Safety

No real credentials, personal data or production endpoints in the repository. Sample data is
made up. Copy from references by explicit file list, never whole folders; exclude `.env*`,
`secrets/`, `certs/`, databases, logs, build output and caches.

## Status

Pre-alpha. Built and tested:
- **Platform:** local authentication, user management and signed-in devices; security hardening
  (rate limits, lockout, CSP, startup guard); operations (System Health, maintenance mode,
  SQLite backups, cleanup).
- **Frontend:** design system with Personalize, help and "What's new", on TanStack Query.
- **Modules:** `audit`, `email` and `spreadsheet_import`.
- **Deployment:** the Windows/IIS kit, verified in blackbox mode only; a local release build
  confirmed an app-specific short name in its manifest, settings and rendered service XML.
- **Adoption:** the Requests example feature, `tools/new_app.py`, `README.md` and
  `docs/GETTING_STARTED.md`; the template update flow proven locally and against GitHub in a
  disposable app.

Not yet done:
- successful CI on GitHub (the initial run failed; the user reports billing is blocking execution);
- service mode, Oracle and a real SMTP relay.

`IDENTITY.md` § Status is the authority.
