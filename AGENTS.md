# Agent instructions

Entry point for any AI coding agent (Claude Code, GitHub Copilot, Codex, Cursor and others).

1. Read [IDENTITY.md](IDENTITY.md) and [ARCHITECTURE.md](ARCHITECTURE.md).
2. Read [.claude/TEAM.md](.claude/TEAM.md) for roles and handoffs. Role definitions live in
   [.claude/agents/](.claude/agents/); reusable guidance lives in [.claude/skills/](.claude/skills/).
   If your tool cannot load them natively, read the relevant files directly: always
   `.claude/skills/andromeda-platform/SKILL.md`, then the role and skills matching your task.
3. Read the **All roles** section and your role's section of [.claude/LESSONS.md](.claude/LESSONS.md).
   Propose new evidence-backed lessons in your task report.
4. Follow [.claude/CLAUDE.md](.claude/CLAUDE.md) for project rules and reference-project safety.

`.claude/` is the single source of truth. Do not copy agents or skills into tool-specific folders.

## Commands

| Task | Command (run from the folder shown) |
| --- | --- |
| Backend install | `backend`: `uv sync` |
| Backend checks | `backend`: `uv run ruff check .` · `uv run ruff format --check .` · `uv run lint-imports` · `uv run mypy` · `uv run pytest` |
| Backend tests on PostgreSQL | `backend`: `uv sync --extra postgres`, then `uv run pytest` with `ANDROMEDA_TEST_POSTGRES_URL=postgresql+psycopg://user@host:5432/postgres` (an account with CREATEDB; see [docs/database.md](docs/database.md)) |
| Backend dev server | `backend`: `uv run uvicorn app.main:create_app --factory --reload` |
| Database migrations | `backend`: `uv run alembic upgrade head` · new revision: `uv run alembic revision --autogenerate -m "..."` · Oracle SQL for review: `uv run alembic upgrade head --sql` with `APP_DATABASE_URL=oracle+oracledb://` |
| First administrator | `backend`: `uv run python -m app.manage create-superadmin --username admin` |
| Demo data | `backend`: `uv run python -m app.manage seed-demo` (requires migrations at head; refused in production) |
| Frontend install | `frontend`: `npm ci` |
| Frontend checks | `frontend`: `npm run lint` · `npm run typecheck` · `npm test` · `npm run build` |
| Frontend dev server | `frontend`: `npm run dev` (proxies `/api` to the backend on port 8000) |
| End-to-end tests | `e2e`: `npm ci` · `npm run install-browsers` (once) · `npm test` (builds the frontend and starts the backend itself; includes axe accessibility scans, alone: `npx playwright test a11y`; see [e2e/README.md](e2e/README.md)) |
| Dependency audits | repo root: `uv run --no-project python .github/scripts/audit_gate.py python` · `... npm frontend` · `... npm e2e`; see [SECURITY.md](SECURITY.md) |
| Windows/IIS deployment | Follow [docs/deploy-checklist.md](docs/deploy-checklist.md) for each install or update |
| Design system | Components in `frontend/src/platform/ui`; re-brand in `frontend/src/app/brand.css`; gallery at `/dev/ui` in `npm run dev`. See [docs/frontend-design-system.md](docs/frontend-design-system.md) |
| API contract | `backend`: `uv run python -m app.openapi_export`, then `frontend`: `npm run gen:api`; commit both |
| Changelog and releases | See [docs/RELEASING.md](docs/RELEASING.md): template changes go in `ANDROMEDA_CHANGELOG.md`, app changes in `CHANGELOG.md` |
