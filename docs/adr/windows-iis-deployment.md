# Windows/IIS deployment

- Status: Accepted; host validation pending
- Date: 2026-12-08

## Context

Andromeda needs a reusable Windows/IIS deployment for internal web apps. The backend is a FastAPI
ASGI app, the frontend a Vite-built React app. The operator already runs DIANA. DIANA ships one
folder containing `web.config` and a `setup.bat` that either runs the app in a CMD window or
installs it as a WinSW service, with IIS pointed at that folder.

Earlier Andromeda kits split IIS, service and bundle files into separate folders. They also
offered an IIS-static alternative and a scripted `--update` mode. On the first server test, the
IIS-static topology returned 403.14. The operator then asked to rebuild the kit from scratch on
DIANA's concept, with a cleaner folder and two clearly separated run methods.

## Decisions

- **One release folder, DIANA-style.** `deploy\build.bat` produces a self-contained folder and
  zip containing the backend, the built frontend in `static\`, a hash-pinned
  `requirements.lock.txt`, `web.config` and the scripts. IIS's physical path is that folder.
- **IIS proxies everything.** URL Rewrite and ARR forward `(.*)` to Uvicorn on
  `127.0.0.1:<APP_PORT>`. The backend serves the web UI (`APP_STATIC_DIR=static`) and the API.
- **IIS never serves files from the folder.** Static MIME types are cleared, default documents and
  directory browsing are off, only `.env*` and `.venv` are hidden, and verbs are allow-listed.
  Broader segment hiding was dropped because it collided with app routes such as `/api/v1/data`.
- **Two explicit run methods, exclusive per folder.**
  - Blackbox: `setup.bat` prepares the folder and runs it in the CMD window; `run.bat` runs it
    again.
  - Service: `service.bat install|start|stop|restart|status|remove`.
  - The blackbox scripts refuse a folder that has a service wrapper installed.
  - One PowerShell engine, `deploy.ps1`, does the work, so both methods share the same
    preparation.
- **Updates by copy-over, as in DIANA.** Stop the app, replace `app\` and `static\`, copy the
  rest, then run `setup.bat` or `service.bat start`. Preparation is idempotent: it installs only
  changed dependencies, backs up SQLite before pending migrations, requires typing `MIGRATE` for
  other databases, and re-syncs the port. There is no separate update mode.
- **Port and identity live in `.env`.** `APP_PORT` (default 8000) is copied into `web.config` and
  the service on every run. `APP_SHORT_NAME` is the service ID. Several apps can share a server.
- **Settings and secrets are separate, as in DIANA.**
  - `deploy\server\env.server.example` is the production template, shipped as `.env.example`
    and copied once to `.env`.
  - Secrets live in `secrets\app.env`, which the app loads after `.env`: the generated
    `AUTH_SECRET_KEY`, plus a database URL completed by a one-time masked password prompt.
  - `certs\` holds a corporate PEM CA named by `APP_CA_BUNDLE`. Non-PEM files and disabled
    verification in production are refused.
  - None of these are in a release, so a copy-over update never touches them. DIANA's
    `secrets\db.env` holds individual password variables; Andromeda stores a complete database
    URL, because the app has one `APP_DATABASE_URL` setting.
- **Startup check.** As in DIANA's `_startup_check.py`, `deploy_tools.py check` separates a
  configuration refusal (exit 42: stop and name the setting, never printing settings values)
  from a dependency import failure (exit 43: rebuild `.venv` once). Database status and the
  password URL also come from `deploy_tools.py`, using the app's own settings, rather than
  PowerShell parsing URLs.
- **The Oracle driver ships in every release** (`oracle` extra in the exported lock), so
  switching `APP_DATABASE_URL` needs no rebuild.
- **Git hygiene, as in DIANA.** `deploy\.gitignore` covers build output, WinSW and server state.
  Each release carries a `.gitignore` for the server folder.
- **WinSW v2.14.2 x64**, verified by SHA-256 and never downloaded or committed. It lives in
  `service\` with a rendered XML. Lifecycle settings:
  - delayed automatic start;
  - restarts after 10 s and 30 s, then no further restarts;
  - a 60 s stop timeout with graceful Uvicorn shutdown;
  - size-rolled logs;
  - one worker on loopback.
- **Service account `NT SERVICE\<APP_SHORT_NAME>`**, rather than DIANA's LocalService:
  - each app gets its own identity;
  - the scripts grant it read/execute on the folder, modify on `data\` and `logs\`, and read on
    the restricted `.env`.
  - The app never runs as LocalSystem. This requires Python installed for all users.
- **Operator confirmations:** type `START` after install, `REMOVE` to uninstall, and `MIGRATE`
  for non-SQLite migrations. Start and install wait for live and ready, and stop the service if
  it is not healthy.
- **Not automated:** IIS installation, ARR's server-wide proxy setting, sites, bindings, TLS
  certificates, DNS, firewall rules and app-pool ACLs. These stay under the host administrator's
  change process and are documented as commands.

## Consequences and limits

- Dropped: the IIS-static topology and its publisher, and the scripted `--update`.
- Copy-over overwrites `web.config`. The port is restored automatically; other customizations
  must be re-applied.
- Packages removed from the lock are not uninstalled. Rollback is manual: restore the previous
  release and the database backup. Migration rollback is not guaranteed.
- The following need an authorized, disposable Windows Server host to validate, because local
  tests do not establish them:
  - IIS URL Rewrite/ARR and HTTPS;
  - WinSW under the Service Control Manager;
  - the virtual-account switch and its ACLs.
- Oracle remains a separate validation effort.
