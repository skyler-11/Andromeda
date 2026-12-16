# Requests: example feature

A small, complete example of an app's own business code. It shows where each piece goes and how
a feature uses the platform without changing it.

| Piece | File | Shows |
| --- | --- | --- |
| Table | `models.py` | A model in the central Alembic history, with check constraints and foreign keys |
| Rules | `service.py` | Business rules, role checks, separation of duties, audit events and emails |
| Queries | `repository.py` | Filtered paging, and a conditional update so two decisions cannot race |
| API | `routes.py`, `schemas.py` | Thin routes, validated input, `canCancel`/`canDecide` hints for the UI |
| Dashboard | `dashboard.py` | Contributing home-page cards through `Registrar.add_dashboard_cards` |
| Account references | `repository.py`, `__init__.py` | `Registrar.add_user_reference`, so deleting an account that has requests anonymises it instead of removing the rows |
| Demo data | `demo.py`, `__init__.py` | `Registrar.add_demo_seeder`: sample requests in every status for `python -m app.manage seed-demo`, added idempotently and within the feature's rules (no self-decision, rejections give a reason) |
| Excel import | `importer.py`, `__init__.py` | `Registrar.add_spreadsheet_import`: requests from a workbook, checked with the same schema as the form; offered only when the `spreadsheet_import` module is on |
| Text | `constants.py` | Messages, error codes and audit action names kept out of the code |
| Wiring | `__init__.py` | The one `register()` function `app/features/__init__.py` calls |
| Tests | `backend/tests/features/test_requests.py` | Access rules, a concurrent-decision race, audit, email and the demo data |

The API is described in `CONTRACT.md` §9a. The frontend half lives in
`frontend/src/features/requests/`.

## Removing the example

Do this when you start a real app, before you add your own features. A disabled or deleted
feature never drops its data on its own, so the table is removed with a migration.

`python tools/new_app.py --name "..." --remove-requests` does all of the steps below when it
creates the app (the migration and contract steps only if `uv` and `npm` dependencies are already
installed; otherwise it lists them). To remove the example by hand later:

**Backend**
1. Delete `backend/app/features/requests/` and `backend/tests/features/test_requests.py`. Its
   demo-data seeder is registered inside that folder, so `seed-demo` then simply adds no requests.
2. In `backend/app/features/__init__.py`, remove `from app.features import requests` and the
   `requests.register(registrar)` line.
3. In `backend/app/migrations/env.py`, remove `import app.features.requests.models`.
4. Create a migration that drops the table. Autogenerate compares the models with a database, so
   first bring your development database to the latest revision:
   `uv run alembic upgrade head`, then
   `uv run alembic revision --autogenerate -m "remove requests example"` (it should contain
   `op.drop_table("requests")`; on a database that is not at the latest revision Alembic stops
   with "Target database is not up to date"). Keep the old revision that created it: databases
   already migrated need the history. Run `uv run alembic upgrade head` again to apply it.
5. Remove section 9a from `CONTRACT.md`, then regenerate the contract:
   `uv run python -m app.openapi_export`, then `npm run gen:api` in `frontend`.

**Frontend**
1. Delete `frontend/src/features/requests/` and `e2e/tests/requests.spec.ts`.
2. In `frontend/src/features/index.ts`, remove `import { requestsFeature } from './requests'` and
   leave the list empty: `const FEATURES: FrontendFeature[] = []`.
3. In `frontend/src/features/help.ts`, remove `import { REQUESTS_HELP } from './requests/requests.help'`
   and leave the list empty: `export const FEATURE_HELP: HelpSource[] = []`.
4. After the backend steps, run `npm run gen:api` in `frontend`.

The generic feature hooks (`FEATURES`, `FEATURE_HELP`, dashboard icons) stay for your own features;
`docs/frontend-design-system.md` ("Adding a feature") explains them.

**Check:** run the backend and frontend checks in `AGENTS.md`. The platform's own tests do not
depend on this feature.
