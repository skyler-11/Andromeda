# Andromeda delivery plan

This is a working handoff, not a release commitment. Verify the repository before acting on each
item; do not treat proposed work as implemented.

## Completed: local authentication and user management

- Added the admin user-management API and screen: bounded search and pagination, role-scoped
  account creation and editing, unlock, and forced temporary-password reset.
- Kept server-side authorization authoritative; deactivation and password reset revoke sessions.
- Protected the last active `SUPER_ADMIN`. Reproduced the SQLite `FOR UPDATE` race, added
  SQLite write serialization and target-row locking, and added regression tests. Checked the
  super-admin lock query against Oracle SQL compilation; a real Oracle runtime test remains open.
- Canceled obsolete identity refreshes so late responses cannot overwrite a newer sign-in or
  sign-out.
- Updated the API contract, generated OpenAPI and frontend types, ADR, identity/status, changelog,
  team lessons and user-management tests.
- Verified: backend Ruff, formatting, import boundaries, mypy and pytest (99 passed); frontend
  lint, typecheck, tests (34 passed), API type check and production build. A browser smoke test
  used synthetic accounts and a separate in-memory SQLite backend; temporary servers/config were
  removed.
- These changes are still uncommitted. No release, Oracle service, or production environment was
  used.

## Windows/IIS deployment phase

Current baseline: IIS 10 proxies all requests to one loopback Uvicorn process, which serves the
Vite frontend and API from a single DIANA-style release folder. The folder runs in a CMD window
(blackbox) or as a WinSW service. Isolated SQLite is for the first smoke test only. These choices
do not authorize deployment to a real server or establish SQLite as a production database.

- Added IIS API proxy and SPA fallback config, WinSW service config, guarded PowerShell frontend
  publishing and service install/removal scripts, and an operator guide.
- The service binds to loopback on port 8000, runs one worker, uses a per-service Windows virtual
  account and restricts `.env` ACLs. Its lifecycle
  now follows DIANA's operational safeguards: delayed start, graceful shutdown, bounded restarts,
  rolling logs, explicit startup confirmation and stop-on-health-failure.
- Local validation passed: backend Ruff, format check, import-linter, mypy and pytest (99 passed);
  frontend API type drift check, lint, typecheck, tests (34 passed) and production build; all
  three PowerShell scripts parsed under Windows PowerShell 5.1; both XML files parsed; publisher
  overlap/config-conflict/`-WhatIf` guards were exercised; and the installer rejected a synthetic
  unverified WinSW binary before system changes. A one-worker Uvicorn process bound to loopback
  returned readiness HTTP 200 with isolated in-memory SQLite.
- A user-reported server test of the earlier static-site topology reached IIS but returned 403.14.
  Successful IIS/ARR/URL Rewrite, HTTPS, WinSW service-control and service-account ACL validation
  remain open; this workspace is not an authorized Windows Server test host.
- Oracle runtime validation remains a separate open item. Do not claim its locking behavior based
  on SQLite tests or SQL compilation alone.
- Added a one-folder bundle, following DIANA's build/setup pattern: `build.bat`, and `setup.bat`
  with `--local` (default), `--service` and `--update`. Also added opt-in backend SPA hosting
  (`APP_STATIC_DIR`) and `create-superadmin --if-no-users`. The backend checks pass (109 tests).
  A local workstation rehearsal covered the build, first run, rerun, browser login and the update
  without a service. The service path has not been run against a real SCM/WinSW install.
- The bundle's default IIS configuration now proxies all traffic to the backend; the previous
  IIS-static configuration and publisher remain available. Existing `.env` and IIS site settings
  are preserved. Local checks covered the rules, packaged app and assets, static publisher, update
  preservation and unset-SPA warning. Verify the new proxy path and HTTPS on the authorized test
  server.
- At the user's request, the bundle now matches DIANA's same-root deployment layout:
  `web.config` is beside `setup.bat`, IIS points at the extracted app folder, and foreground CMD
  operation remains available without a service. The root config blocks private paths and
  disables IIS static-file fallback. Updates keep differing root configs and save `.new` for
  review. Actual IIS private-file denial and fail-closed behavior require host validation.
- At the user's request, the deploy kit was rebuilt from scratch on DIANA's concept. The layout
  is now:
  - `deploy\build.bat`, which builds into `deploy\staging\`;
  - `deploy\server\`, which holds the files shipped in each release;
  - `setup.bat`/`run.bat` for blackbox mode and `service.bat` for service mode, both driven by
    the `deploy.ps1` engine;
  - `APP_PORT` in `.env`;
  - updates by copy-over.

  The IIS-static option, its publisher and `--update` were removed. Broad hidden segments were
  narrowed to `.env*`/`.venv` because they blocked app routes such as `/api/v1/data`.

  The build, first preparation, idempotent re-run, `run.bat` on a custom port, port sync and the
  refusal paths were rehearsed locally. WinSW, SCM, ACLs and IIS still need the test server.
- After comparing DIANA's deploy folder again, the remaining DIANA pieces were added:
  - `env.server.example`, shipped as `.env.example`;
  - a `secrets\app.env` overlay, holding the generated auth key and a database password that is
    prompted once. The settings classes now load it after `.env`;
  - `certs\`, with `APP_CA_BUNDLE`, `APP_TLS_VERIFY` and `app.platform.tls`;
  - a `deploy_tools.py` startup check (exit 42 for config, 43 for a broken venv, which triggers
    an automatic rebuild);
  - the Oracle driver in every release;
  - `deploy\.gitignore` and a release `.gitignore`.

  The rehearsal from the zip found and fixed two defects:
  - a one-line-output PowerShell unwrapping bug in the database-status call;
  - non-ASCII passwords being lost in a PowerShell pipe. The password now travels in a process
    environment variable.

  The rehearsal also covered:
  - a binary CA, which was refused without a rebuild;
  - a deleted package, which triggered an automatic rebuild;
  - the Oracle password storage, with a stubbed prompt and no Oracle server;
  - private paths, which returned only the web UI shell.
- The user verified blackbox mode behind IIS with HTTPS on the Windows test server. Sign-in,
  user management, deep-link reload, creating and signing in as a second user, private-path
  denial, and a 502.3 with the app stopped all passed. Service-mode testing is deferred by the
  user's decision; the work moves on to testing and optional modules.

## Next steps

1. Deferred by the user: on the Windows test server, verify service mode (`service.bat
   install/start/stop/restart/remove`), the `NT SERVICE` account and its ACLs, restart after
   reboot, and a copy-over update with rollback. Blackbox mode behind IIS with HTTPS is already
   verified, and so is the real client address: signed-in devices showed the user's PC address
   (10.x), not 127.0.0.1, so rate limits and lockout work per client.
2. Record any IIS machine-wide ARR configuration changes and reverse them only with
   authorization.
3. Done since the deploy phase (see `ANDROMEDA_CHANGELOG.md` Unreleased): design system, `audit`
   and `email` modules, Playwright tests, security hardening (step 1), operations (step 2), and
   design/UX with the TanStack Query data layer (step 3).
4. "Make it adoptable":
   1. Done: housekeeping (status documents, an empty app `CHANGELOG.md`, `tools/check_sizes.py`).
   2. Done: a removable "Requests" example feature (submit, approve, reject).
   3. Done: logging and observability (access log, rotating log file, standard-library loggers
      in the same format with the user, browser error reports, request ID on error pages, log
      viewer).
   4. Done: a visual polish pass toward CATHERINE's look, including the split sign-in layout.
   5. Done: `tools/new_app.py`, and the `template` remote update flow proven locally and against
      GitHub in a disposable app; its app-specific feature survived a clean merge from `main`.
   6. Done: `README.md` and `docs/GETTING_STARTED.md`.
   7. Done: released `andromeda-v0.3.0` (tagged locally).
   8. Done: pushed to GitHub after confirmation. The first hosted CI run failed; the user reports
      a billing issue is blocking hosted execution, so rerun when resolved.
5. Step 4 (quality), implemented and locally verified:
   - wider security tests and a built-frontend bundle check in CI;
   - axe-core accessibility scans in light/dark themes, with serious and critical findings gated;
   - weekly dependency audits and Dependabot, with documented exception policy;
   - a Windows/IIS deploy checklist;
   - an idempotent demo-data command and feature seeder hook, refused in production.
   The workflow was attempted on GitHub but did not complete successfully because of a
   user-reported billing issue.
6. Done locally: a clean deployment bundle from a disposable app used its custom short name in the
   bundle folder, manifest, server settings and rendered service XML. Still open: verify service
   mode; try email against the real SMTP relay; validate Oracle on a disposable instance; the
   Docker/Linux option; the remaining planned modules.
7. Done locally: the `spreadsheet_import` module (Excel import with a preview step and a
   checksum-guarded commit, 5 MB / 5,000 rows / first visible sheet by default). Requests is the
   first user. It was verified with backend and frontend tests and in a browser against a local
   backend. Not yet tried behind IIS or with Oracle.
