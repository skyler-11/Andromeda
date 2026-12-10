# Getting started: a new app from Andromeda

This guide takes you from an empty folder to a running app with its own name, an administrator,
your branding and a first feature, and shows how to take template updates later.

## 1. Prerequisites

- Git
- Python 3.12 or newer and [uv](https://docs.astral.sh/uv/)
- Node.js 22.22+ or 24.15+ (npm comes with it)
- A clone URL for the Andromeda template repository

Commands below use PowerShell; they work the same in other shells except `copy`.

## 2. Create the app

Clone the template into a folder named after your app and run the new-app script **once**, before
you change anything:

```powershell
git clone <andromeda-repository-url> leave-planner
cd leave-planner
python tools/new_app.py --name "Leave Planner" --dry-run
python tools/new_app.py --name "Leave Planner"
```

`--dry-run` lists every change and writes nothing. Without it the script shows the same list and
asks before applying it.

| Option | Meaning |
| --- | --- |
| `--name` | Display name, up to 60 characters, without `# " ' $ \ `` ` or control characters |
| `--short-name` | Identifier used for cookies, browser storage, log files and service names: a lowercase letter, then `a-z`, `0-9` or `_`, up to 31 characters. Default: derived from the name (`Leave Planner` → `leave_planner`). `andromeda` is refused |
| `--remove-requests` / `--keep-requests` | Delete or keep the Requests example feature. Without either, the script asks |
| `--yes` | Apply without asking (needed when there is no terminal, e.g. in a script) |

What it changes:

- `APP_NAME` and `APP_SHORT_NAME` in `backend/.env.example` and
  `deploy/server/env.server.example`, and `VITE_APP_SHORT_NAME` in `frontend/.env`.
- `CHANGELOG.md`: the template's sample notes are replaced by an empty `## [Unreleased]`. The app
  version stays `0.1.0`.
- With `--remove-requests`: the example's backend and frontend folders, tests and e2e test, its
  wiring in `backend/app/features/__init__.py`, `backend/app/migrations/env.py`,
  `frontend/src/features/index.ts` and `frontend/src/features/help.ts`, and `CONTRACT.md` §9a.
  If the backend `.venv` and frontend `node_modules` already exist, it also creates the migration
  that drops the `requests` table and regenerates the API contract; otherwise it lists those
  commands as next steps.
- Git: renames the `origin` remote to `template` and removes the branch's upstream, so a plain
  `git push` can never send app commits to the template.

It does not commit, and it leaves platform code, tests, CI and the platform version alone.

It refuses to run, changing nothing, when the folder is not the top of a git clone, when the
working tree has uncommitted changes, or when the clone was already initialised
(`APP_SHORT_NAME` in `backend/.env.example` is no longer `andromeda`).

If you prefer to keep Requests for now as a reference, remove it later with the steps in
[backend/app/features/requests/README.md](../backend/app/features/requests/README.md).

## 3. First run

```powershell
cd backend
copy .env.example .env
uv sync
uv run alembic upgrade head
uv run python -m app.manage create-superadmin --username admin
uv run uvicorn app.main:create_app --factory --reload
```

`create-superadmin` asks for the password (at least 12 characters by default). In a second
terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open the address Vite prints (by default `http://localhost:5173`) and sign in as `admin`. Vite
forwards `/api` to the backend on port 8000.

**Optional: demo data.** To try the screens with something in them, run
`uv run python -m app.manage seed-demo` in `backend` (after `alembic upgrade head`). It asks for
one password (same rules as above; `--password-stdin` reads it from a pipe) and creates made-up
accounts that all use it: two administrators (`demo.admin`, `demo.reviewer`), several users, one
that must change its password (`demo.newcomer`) and one inactive (`demo.former`), all with
`@example.com` addresses. Features add their own sample data, such as a few requests in each
status. Running it again adds nothing and changes no existing account. It refuses to run when
`APP_ENVIRONMENT=production`; never use it on a database with real users.

`.env` is local and never committed. Without `AUTH_SECRET_KEY`, development uses a random key, so
every backend restart signs everyone out; to avoid that, generate one with
`uv run python -c "import secrets; print(secrets.token_urlsafe(48))"` and put it in `.env`.
Optional modules are switched on with `APP_MODULES` (for example `APP_MODULES=audit,email`); see
the comments in `.env.example`.

**Check that everything works** by running the checks in [AGENTS.md](../AGENTS.md#commands):

```powershell
cd backend;  uv run ruff check . ; uv run lint-imports ; uv run mypy ; uv run pytest
cd frontend; npm run lint ; npm run typecheck ; npm test ; npm run build
cd e2e;      npm ci ; npm run install-browsers ; npm test
```

`npm run install-browsers` is needed once per machine.

## 4. Save it to your own repository

Create an empty repository for the app (no README or licence, so the histories do not clash),
then:

```powershell
git add -A
git commit -m "Start Leave Planner from Andromeda"
git remote add origin <your-app-repository-url>
git push -u origin main
```

From now on `origin` is your app and `template` is Andromeda. Never push to `template`.

## 5. Make it yours

| What | Where |
| --- | --- |
| Colours: the `primary`, `secondary` and `gold` scales and the top bar's gradient | `frontend/src/app/brand.css` (see "Colours and re-branding" in [frontend-design-system.md](frontend-design-system.md)) |
| Sign-in panel words (`AUTH_PANEL`) and the optional public landing page (`LANDING`) | `frontend/src/app/brand.ts` |
| Logo and icons | `frontend/public/`: `brand-mark.svg`, `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` |
| Name shown in the UI and the browser tab | `APP_NAME` in `backend/.env` (and the server's settings file when deployed) |
| What's new | `CHANGELOG.md`, one `## [x.y.z] - YYYY-MM-DD` section per release |

After changing colours, run `npm test` in `frontend`: `src/app/brand.test.ts` fails when text or
focus contrast drops below the accessibility thresholds.

## 6. Your first feature

App code goes in `backend/app/features/<name>/` and `frontend/src/features/<name>/`, never in
`platform/`. That keeps template updates merging cleanly.

The Requests example shows the shape end to end; copy it, then delete it:

- Backend: [backend/app/features/requests/README.md](../backend/app/features/requests/README.md)
  lists each file and what it shows. Register the feature in `backend/app/features/__init__.py`
  and import its models in `backend/app/migrations/env.py`, then create its migration with
  `uv run alembic revision --autogenerate -m "add <name>"` (after `uv run alembic upgrade head`).
- API: describe the routes in `CONTRACT.md`, then run `uv run python -m app.openapi_export` in
  `backend` and `npm run gen:api` in `frontend`, and commit both generated files.
- Frontend: "Adding a feature" in [frontend-design-system.md](frontend-design-system.md) covers
  the files, the patterns and the two registration points (`src/features/index.ts` and
  `src/features/help.ts`).

Record user-facing changes in `CHANGELOG.md` under `## [Unreleased]`. Versions and tags follow
[RELEASING.md](RELEASING.md).

## 7. Taking template updates

When Andromeda releases a fix or feature:

```powershell
git fetch template --tags
git merge template/main
```

Then read the new entries in `ANDROMEDA_CHANGELOG.md`, especially any **Breaking** notes, and
run all the checks. Template tags are named `andromeda-vX.Y.Z`, so they never clash with the app's
`vX.Y.Z` tags. `GET /api/v1/meta` reports `platformVersion`, the template release the app is on.

Commit the app's initial setup before the first merge. Most updates merge without conflicts
because the template and the app edit different files. Expect conflicts in these cases:

- `CHANGELOG.md`, `backend/.env.example` or `deploy/server/env.server.example`, when the template
  changes lines next to the ones the app changed. Keep the app's values and add the template's new
  settings.
- Files of the Requests example, if the app removed it and the template later changed them
  (a "modify/delete" conflict). Keep them deleted: `git rm <path>`.
- Any `platform/` file the app edited. Avoid this: make shared fixes in the template, release
  them, then merge.

If a merge goes wrong, `git merge --abort` returns to where you were.
