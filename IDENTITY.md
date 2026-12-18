# Andromeda — Identity

> **Andromeda** is a secure, modular React + FastAPI starter for internal business web apps.

Read this first. It is the single source for what Andromeda is, why it exists, and the rules it
follows. Every agent on the team loads the same facts through the
[`andromeda-platform`](.claude/skills/andromeda-platform/SKILL.md) skill. Update this file only when
one of these facts changes.

## Mission

Start every new internal web app from a production-ready base, so that only the business logic has
to be written.

Test every decision against it: does this reduce the work of the *next* app without making the
template harder to understand?

## Who it is for

- **Builder:** one developer (the owner), working with a multi-agent AI team.
- **Target apps:**
  - internal HR and admin systems
  - approval and workflow systems
  - data entry and reporting dashboards
  - finance and money-handling apps
  - integrations and automation (RPA, email, SharePoint)

## What it is, and what it is not

| Andromeda **is** | Andromeda **is not** |
| --- | --- |
| A starter repository that each new app is created from | A framework or library that apps install |
| A shared platform plus optional modules, all off by default | A place for any app's business code |
| Neutral and unbranded; each app adds its own branding | A copy of CATHERINE or DIANA |
| Kept current; apps pull platform fixes from a `template` Git remote | A one-time copy that is abandoned after creation |

## Lineage

| Source | What Andromeda takes from it | Status |
| --- | --- | --- |
| **CATHERINE** 1.0.0-dev.48 (React + Node/Express + Oracle template) | Frontend base, design system, admin and support pages, and the designs of its platform features | Read-only reference |
| **DIANA** (NTENDA), in production (React + FastAPI port of CATHERINE's platform) | FastAPI layering, middleware and security patterns, Oracle lessons, deploy kit, and the multi-agent team | Read-only reference; **never modified** |

Code from either source is **rewritten** into Andromeda's structure, not copied as-is. Their
domain code (eMeal, NTE/DA cases, HRIS-specific rules), branding and history are never imported.

## Glossary

| Term | Meaning |
| --- | --- |
| **Platform** | The shared core every app gets: auth, security, admin, logging, metrics, audit, changelog, app shell. Lives in `platform/`. |
| **Module** | An optional, self-contained capability (for example, email, scheduler, workflow). Off by default; switched on per app in settings. |
| **Feature** | An app's own business code. Lives in `features/`. Never part of the template. |
| **Provider** | A swappable implementation behind one interface (for example, the local, Keycloak or HRIS login provider). |
| **Contract** | The agreed API between backend and frontend: paths, request and response shapes, envelope, error codes. |
| **App** | A product created from Andromeda. |
| **Template remote** | The Andromeda Git repository that an app pulls platform updates from. |
| **ADR** | Architecture decision record: a short file explaining one design decision and why it was made. |

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | TypeScript (strict), React 19, Vite, Tailwind CSS v4, React Router 8 |
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2 (**synchronous by default**), Alembic, structlog |
| Database | SQLite for development and small deployments; Oracle (thin or thick mode) or PostgreSQL optional |
| Cache | In-memory by default; Redis when running several workers |
| Deployment | Windows/IIS service kit; Docker/Linux option |
| Automated checks | GitHub Actions |

## Platform and modules

**Planned platform (always on):** local login with Argon2 hashing, JWT in HTTP-only cookies, CSRF,
token rotation and revocation, login lockout, rate limiting, security headers and filters, request
IDs, structured logging, health and readiness checks, metrics, audit log, admin management
(`SUPER_ADMIN`, `ADMIN`, `USER`), changelog, read-only mode, graceful shutdown, app shell and
design system, personalization.

**Optional modules (version 1, all off by default):**

| Release stage | Modules |
| --- | --- |
| 1.0-alpha | Oracle support (with platform, Docker option, GitHub Actions) |
| 1.0-beta | Email and alerts · Scheduler and business calendar · File attachments · Excel/PDF export and Excel upload wizard |
| 1.0-rc | Keycloak sign-in · HRIS/directory connector · Backup, purge and integrity checks |
| 1.0 | Workflow/approval engine, with a sample approval flow |

## Principles

1. **The platform never depends on app code.** `platform/` must not import from `modules/` or
   `features/`. Modules plug in through registration points (router, startup task, menu entry,
   provider). Enforced by import-linter and an ESLint rule.
2. **Modules have clear ownership:** keep their code, settings, tests and documentation together
   where practical. Migrations belong to the central Alembic history; disabling a module never
   deletes its data.
3. **Outside systems sit behind providers:** login, email, file storage, scheduler, cache. Each has
   one interface and a test version.
4. **Settings are split per module.** A module's settings load only when it is switched on.
5. **One database approach:** synchronous SQLAlchemy behind repositories, normally one session per
   request, with explicit transaction boundaries.
6. **Small units:** about 400 lines per file and 50 per function, with an automated warning.
7. **Comments explain why, not when.** History belongs in commits, the changelog and ADRs.
8. **The frontend mirrors the backend's layers:** API → hook → view, with API types generated from
   FastAPI's OpenAPI description.
9. **Pragmatic, not academic.** Add an interface only where there are, or will likely be, two
   implementations.
10. **Automate enforceable checks** in GitHub Actions and test every module both on and off.
    Apply judgment in reviews for rules that cannot be checked mechanically.

## Sources of truth

1. **Code is evidence of current behavior, not proof of correctness.** If it conflicts with the
   intended contract or architecture, investigate before deciding whether code or documentation
   needs changing.
2. **The contract governs the API boundary.** Only the `architect` or `backend-developer` agent may
   change it.
3. **Design decisions are recorded as ADRs** in `docs/adr/`.
4. **CATHERINE and DIANA are read-only references.** Nothing is ever written to them.
5. **Production safety:** no real credentials, personal data or production endpoints are ever
   committed. Only made-up sample data is used.

## Team

Andromeda is built and maintained by a multi-agent team adapted from DIANA's:

| Agent | Lane |
| --- | --- |
| `architect` (lead) | Plan and API contract |
| `backend-developer` | FastAPI endpoints, schemas, services |
| `database-engineer` | Models, repositories, migrations, pooling |
| `frontend-developer` | React UI and client API layer |
| `ui-ux-designer` | Read-only page design and accessibility guidance |
| `anti-pattern-auditor` | Read-only maintainability and coupling review |
| `performance-engineer` | Read-only performance analysis and measurement plans |
| `integration-specialist` | Email, SharePoint, RPA and webhook adapters |
| `qa-tester` | Unit, integration, contract, security and performance tests |
| `resilience-engineer` | Failure design, chaos and reliability tests |
| `code-reviewer` | Read-only review |
| `security-auditor` | Read-only security audit |
| `devops` | Windows/IIS and Docker deployment, CI |
| `docs-writer` | READMEs, ADRs, runbooks, guides |

The [team charter](.claude/TEAM.md) defines responsibilities, approval rules and handoffs.

## Decisions made

| Decision | Choice |
| --- | --- |
| Backend | FastAPI only |
| Database access | Synchronous SQLAlchemy by default |
| Template updates | `template` Git remote; shared code kept in `platform/` |
| Deployment | Windows/IIS, plus a Docker/Linux option |
| Automated checks | GitHub Actions |
| Branding | Neutral |
| Version 1 scope | Platform plus all nine optional modules, released in stages |
| AI team | DIANA's agents and skills, cleaned of DIANA content, plus selected CATHERINE skills |

## Status

**Pre-alpha: platform core, two modules, the Windows/IIS kit and the new-app flow are built and
released as `andromeda-v0.3.0`.**

Built and tested (backend, frontend unit and Playwright end-to-end tests, run locally):
- **Platform core:** settings, response envelope, error handling, request IDs, security
  headers with a strict CSP, health/metadata routes, explicit module registration, Alembic
  migrations with reviewable Oracle SQL.
- **Authentication and accounts:** cookie sessions with refresh rotation, CSRF, roles, forced
  password change, emailed set-password links, user management, signed-in devices.
- **Protection:** production startup guard, request size limits, rate limiting, progressive
  lockout with a CLI unlock.
- **Operations:** System Health (route timings, recent errors, job status, alerts, log viewer),
  an access log and rotating log file, browser error reports, maintenance mode, scheduled SQLite
  backups with a CLI restore, cleanup of expired data, graceful restarts.
- **Frontend:** TypeScript design system with themes, per-user Personalize (accents, custom
  colour, sidebar or top navigation), dashboard, TanStack Query data layer, help pages and a
  "What's new" viewer.
- **Modules:** `audit`, `email` and `spreadsheet_import` (Excel import with preview and commit;
  Requests is the first user), each tested on and off.
- **Enforcement:** import boundaries, API-type drift, lint, types and a size-warning script, in a
  GitHub Actions workflow; dependency audits and a built-frontend security check are also
  configured in CI.
- **Quality:** wider backend security tests, axe-core browser scans for key pages in light and
  dark themes, weekly dependency audits/Dependabot, a Windows/IIS deploy checklist, and an
  idempotent demo-data command with a feature seeder hook.
- **Adoption:** a removable "Requests" example feature, `tools/new_app.py`, `README.md` and
  `docs/GETTING_STARTED.md`. The `template` remote update flow was proven locally with throwaway
  sample apps (Requests kept and removed), and against GitHub in a disposable app initialized at
  the 0.3.0 release commit: a synthetic app feature survived a clean merge from `template/main`.
- **Deployment identity:** a clean bundle was built from a disposable `ops_console_test` app.
  Its folder, manifest, server settings and rendered service XML used the custom short name;
  no Windows service was installed.

Verified on the Windows test server: blackbox mode behind IIS with HTTPS, and IIS passing the real
client address to the app.

Not yet verified:
- GitHub Actions CI and audit checks: the initial run was attempted but failed; the user reports a
  billing issue is blocking hosted execution, so rerun after it is resolved;
- service mode;
- Oracle against a real database, and email against a real SMTP relay;

Not yet built:
- the Docker/Linux option and Redis;
- seven of the nine planned modules.

Next:
1. Rerun CI on GitHub when hosted execution is available.
2. Verify service mode, Oracle and email as listed above.
