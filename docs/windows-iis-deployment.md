# Windows Server and IIS deployment

Andromeda ships one release folder that runs on a Windows server in one of two ways:

- **Blackbox:** the app runs in a CMD window (`setup.bat`, then `run.bat`). Use it for trials
  and test servers.
- **Windows service:** WinSW runs the app as a service (`service.bat install`). Use it when the app
  must survive logoff and reboot.

In both, one loopback Uvicorn process serves the built web UI and the API. IIS points at **the
same folder** and proxies every request to it. The layout follows the DIANA deploy kit: one
folder, with `web.config` next to the scripts.

```text
Browser --HTTPS--> IIS site (physical path = release folder, web.config)
                     --> http://127.0.0.1:<APP_PORT>/  (Uvicorn: web UI + /api)
```

This is an operator procedure. Blackbox mode behind IIS with HTTPS has been verified on a Windows
test server; the service mode and the update procedure have not. See
[Verification status](#verification-status).

For each installation or update, work through the
[deploy checklist](deploy-checklist.md): backups, migration and settings review, the
deployment steps, verification and rollback.

## Prerequisites

| Where | Needs |
| --- | --- |
| Build machine | Node.js matching the frontend `engines` range, npm, `uv`, a clean checkout of the release |
| Server, both methods | Windows Server 2016+ (IIS 10) or Windows 10/11 for a local trial; Python 3.12+ x64; access to PyPI or a configured pip index on first setup and after dependency changes |
| Server, service | Python installed **for all users** (the service account cannot run a per-user install); WinSW x64 v2.14.2 from the [official release](https://github.com/winsw/winsw/releases/tag/v2.14.2), SHA-256 `77bc980a0ad882ada588d7682ad4281fcdf4a540e6dd599e35d3a28d1f622448`, never committed |
| Server, IIS | URL Rewrite 2.x and ARR 3.x, with ARR **Enable proxy** turned on (a server-wide setting; get the IIS administrator's approval); an HTTPS binding with a certificate that matches the host name |

The kit does not create certificates, DNS records, firewall rules or IIS sites.

## Kit layout

| Path | Contents |
| --- | --- |
| `deploy\build.bat`, `deploy\build.ps1` | Build a release into `deploy\staging\` (git-ignored) |
| `deploy\server\setup.bat`, `run.bat` | Blackbox mode |
| `deploy\server\service.bat` | Service mode: `install`, `start`, `stop`, `restart`, `status`, `remove` |
| `deploy\server\deploy.ps1` | The engine behind the three scripts; not run directly |
| `deploy\server\deploy_tools.py` | Python checks the engine runs with the app's own settings: startup check, database status, password URL |
| `deploy\server\env.server.example` | Server settings template, shipped as `.env.example` |
| `deploy\server\service.xml` | WinSW template, rendered to `service\<APP_SHORT_NAME>.xml` |
| `deploy\server\web.config` | IIS proxy-all configuration |
| `deploy\server\certs\README.txt` | Where the corporate CA goes on the server |
| `deploy\server\release.gitignore` | Shipped as `.gitignore`, so a server folder under source control never tracks state or secrets |
| `deploy\server\README.txt` | Operator quick card shipped in every release |
| `deploy\.gitignore` | Keeps `staging\`, WinSW and any server state from in-place testing out of git |

## 1. Build a release

On the build machine, from the repository root:

```bat
deploy\build.bat
```

The build:

1. checks that the generated API types are current, then builds the frontend;
2. stages `backend\app`, `alembic.ini` and `pyproject.toml`;
3. copies `frontend\dist` to `static\`;
4. exports the hash-pinned runtime lock `requirements.lock.txt` from `uv.lock`, including the
   `oracle` extra so a server can switch to Oracle without a rebuild;
5. adds the `deploy\server` files (`env.server.example` as `.env.example`, `release.gitignore`
   as `.gitignore`, `certs\README.txt`) and writes `bundle.json` (name, version, commit, build
   time). `APP_SHORT_NAME` in `env.server.example` names the release.

The output is `deploy\staging\<APP_SHORT_NAME>-<version>-<commit>[-dirty]\` plus a `.zip`. Pass
`-NoZip` to skip the archive. A `-dirty` suffix means the working tree had uncommitted changes, so
use that release for testing only. If `deploy\server\WinSW-x64.exe` exists and matches the pinned
hash, it is included in the release.

A release never contains `.env`, `secrets\`, a certificate, `.venv`, `data\`, `logs\` or
`service\`, so it is safe to copy over an installed folder.

## 2. Configure

Copy the release to a permanent local folder, for example `D:\Apps\myapp`. For a service, do not
use a folder under `C:\Users` or a network path.

Like DIANA, the server keeps settings and secrets apart:

| Path | Holds | Created by |
| --- | --- | --- |
| `.env` | Settings only: production values from `env.server.example`, SQLite in `data\` | First run copies `.env.example`; never overwritten |
| `secrets\app.env` | Passwords and keys. Overrides `.env` (the app loads `.env`, then this file) | First run generates `AUTH_SECRET_KEY`; one-time prompts add `APP_DATABASE_URL` (database password) and `EMAIL_SMTP_PASSWORD` (email module with an SMTP login) |
| `certs\` | Corporate CA in PEM form, e.g. `certs\ca.cer` | The operator; see below |

`.env` and `secrets\` are restricted to SYSTEM, Administrators and the installing user, plus read
for the service account in service mode. When the template changes, compare `.env` with the new
`.env.example` after an update. The app's development settings template
(`backend\.env.example`) and `env.server.example` are checked to cover the same settings.

The deployment identity comes from `.env`:

| Setting | Used for |
| --- | --- |
| `APP_PORT` (default 8000) | Loopback port. The scripts copy it into `web.config` and the service. Use a unique port per app on a shared server. |
| `APP_SHORT_NAME` | Service name and virtual account (`NT SERVICE\<name>`). Lowercase letters, digits and `_`, up to 31 characters. |
| `APP_NAME` | Service display name |

To change these before the first run, create `.env` yourself from `.env.example`. Never share
`.env` or `secrets\`.

Secure cookies mean remote users must sign in over HTTPS through IIS.

### Oracle database

The release includes the `oracledb` driver (thin mode). Put the URL **without** the password in
`.env`:

```ini
APP_DATABASE_URL=oracle+oracledb://app_user@db-host:1521/?service_name=APPDB
```

The next `setup.bat` or `service.bat install`/`start` sees the missing password and asks for it
once, masked. It stores the full URL, with the password URL-encoded, in `secrets\app.env`. The
password reaches the helper through a process environment variable, never a command line. Before
migrating a non-SQLite database, you must type `MIGRATE` after backing it up with its approved
procedure. Oracle itself is not yet validated against a real database; see "Database and
migrations" in `ARCHITECTURE.md`.

### Corporate CA (`certs\`)

For outbound HTTPS to internal services such as SSO, a mail relay or webhooks whose certificates
come from a corporate CA:

1. Export the root CA as "Base-64 encoded X.509 (.CER)", which is PEM, and save it as
   `certs\ca.cer`.
2. Set `APP_CA_BUNDLE=certs/ca.cer` in `.env`.
3. Re-run `setup.bat` or `service.bat restart`.

The app refuses to start if the file is missing or binary (DER), and `APP_TLS_VERIFY=false` is
refused in production. Integrations take their trust from `app.platform.tls`: `verify_option()`
for HTTP clients and `ssl_context()` for SMTP or LDAP. The IIS HTTPS certificate is separate: it
belongs in the Windows certificate store, bound to the site.

## 3a. Blackbox mode (CMD window)

```bat
setup.bat                         :: first time, and after every update
run.bat                           :: later starts
```

`setup.bat` prepares the folder, then serves the app in that window until Ctrl+C or until the
window is closed. Each preparation step is skipped when there is nothing to do:

1. create `.env`, `secrets\app.env`, `data\`, `logs\` and `certs\`;
2. create `.venv` and install `requirements.lock.txt` with `--require-hashes`; this is skipped
   when the lock is unchanged;
3. start the app once to check the configuration, warning if `APP_STATIC_DIR` is unset. As in
   DIANA's `_startup_check.py`, the outcome is one of two:
   - a configuration refusal stops with `CONFIGURATION REFUSED` and the setting to fix. Only
     the field and message are shown, never the settings values;
   - a dependency that fails to import rebuilds `.venv` once automatically;
4. create or migrate the database. If a password is missing, ask for it first. An existing SQLite
   file is backed up to `data\backups\` first. For other databases you must type `MIGRATE` after
   backing up with the approved procedure;
5. on a database without accounts, prompt for the first administrator's password;
6. set the port in `web.config` to match `APP_PORT`.

Options: `--no-start`, `--admin <name>` (default `admin`), and `--python "<path>\python.exe"`.

`setup.bat` refuses to run if the port is busy, or if the folder is installed as a service.

## 3b. Windows service mode

From an elevated command prompt in the folder:

```bat
service.bat install    :: prepare, install, then type START to start
service.bat status     :: state and health (no elevation needed)
service.bat stop
service.bat start      :: prepare again (deps, backup + migrate) and start; applies updates
service.bat restart
service.bat remove     :: type REMOVE; .env, data, logs and .venv are kept
```

`install` takes `--python`, `--winsw "<path>\WinSW-x64.exe"` (default: next to `service.bat`) and
`--admin`. It:

- runs the same preparation as setup, requiring an all-users Python;
- checks WinSW against the pinned SHA-256, copies it to `service\<APP_SHORT_NAME>.exe` and
  renders `service\<APP_SHORT_NAME>.xml`;
- registers the service with delayed automatic start, restarts after 10 s and 30 s, a 60 s stop
  timeout, and size-rolled logs in `logs\`;
- switches the service to the virtual account `NT SERVICE\<APP_SHORT_NAME>`, which is not
  LocalSystem or LocalService;
- grants that account read/execute on the folder, modify on `data\` and `logs\`, and read on
  `.env` and `secrets\`.

`start` and `install` wait for `/api/v1/health/live` and `/ready`. If the app is not healthy within
90 seconds, the service is stopped again.

`install` refuses to proceed if:

- the folder is under `C:\Users` or a UNC path;
- a service with the same name is registered from another folder;
- WinSW is missing or unverified;
- the port is busy.

Once a folder is installed as a service, `setup.bat` and `run.bat` refuse to run there, so the
two methods are never mixed. `service.bat remove` returns the folder to blackbox mode.

## 4. Put IIS in front

The same steps apply to both methods.

1. Confirm `http://127.0.0.1:<APP_PORT>/` shows the web UI on the server.
2. Create the IIS site, or edit an existing one, and set its **physical path to the release
   folder**. Its `web.config` is ready to use, so there is nothing else to publish.
3. Give the app pool read access to the root, `web.config` and `offline.html`. Do not make this
   recursive, so that `.env`, `secrets`, `data` and `logs` stay private:

   ```bat
   icacls "D:\Apps\myapp" /grant "IIS AppPool\<pool>:(RX)"
   icacls "D:\Apps\myapp\web.config" /grant "IIS AppPool\<pool>:(R)"
   icacls "D:\Apps\myapp\offline.html" /grant "IIS AppPool\<pool>:(R)"
   ```

   "Cannot verify access" under **Test Settings** in IIS Manager is normal for app-pool
   identities.
4. Add the HTTPS binding and certificate.
5. Test `https://<host>/api/v1/health/ready`, sign in, and reload a deep link such as
   `/admin/users`. Use a current browser such as Edge; Internet Explorer is not supported.

`web.config` does the following:

- proxies `(.*)` to `http://127.0.0.1:<APP_PORT>/` and keeps the query string;
- clears IIS static MIME types and turns off default documents and directory browsing, so IIS
  never serves files from the folder itself;
- allows only GET, POST, PUT, PATCH, DELETE and HEAD;
- removes the `Server` and `X-Powered-By` headers;
- hides `.env`, `.env.example` and `.venv`;
- answers a 502, which ARR sends when the app is not running, with `offline.html` instead of the
  raw IIS page. That page is self-contained (inline style and drawing, no script) and reloads the
  same address every 15 seconds, so users land back where they were. Only 502 is replaced: the
  app never sends one, and its own 404, 500 and 503 (maintenance, database unavailable) answers
  pass through unchanged. If the page is missing or unreadable, IIS shows its own 502 page.

Other paths are not hidden, because app routes such as `/api/v1/data` would collide with folder
names. That is still safe: IIS serves no files, and the backend serves only `static\`. For
example, `/secrets/app.env` and `/certs/ca.cer` return the web UI shell, never the files.

It uses no locked sections, so no server unlock is needed. ARR adds `X-Forwarded-For`, and Uvicorn
trusts forwarded headers from `127.0.0.1` only. Do not add static MIME maps, child `web.config`
files or nested applications.

Rate limits and sign-in lockout group requests by client address, so check once that the real
address arrives: with the `audit` module on, sign in from another PC and open **Audit log**. The
entry's client IP must be that PC's address, not `127.0.0.1` or the server's own address. If it is,
every user shares one limit; check ARR's proxy settings before going live.

If every administrator is locked out, open a command prompt in the release folder on the server and
run `.venv\Scripts\python -m app.manage unlock --username <name>`. It clears every sign-in lock on
that name.

| IIS error | Usual cause |
| --- | --- |
| 403.14 | The site's physical path is not the release folder, so `web.config` is not there |
| 404 | ARR **Enable proxy** is off, or the path is blocked on purpose (`.env`, `.venv`) |
| 500.19 | URL Rewrite is not installed, or a section is locked on this server |
| 502.3 | The app is not running; start `run.bat` or `service.bat start`. Users normally see `offline.html` instead; the raw page means it is missing or the pool cannot read it |

## 5. Update and roll back

Use the copy-over procedure, with the [deploy checklist](deploy-checklist.md) for the checks
before and after it:

1. Stop the app: close the CMD window, or run `service.bat stop`.
2. Back up `.env` and `secrets\`, keeping them access-controlled. Back up a non-SQLite database
   with its approved procedure.
3. Delete the old `app\` and `static\` folders, then copy the new release's files over the folder.
   Deleting them first removes stale files. `.env`, `secrets\`, certificates in `certs\`,
   `.venv`, `data\`, `logs\` and `service\` are not in the release, so they are kept.
4. Start again with `setup.bat` or `service.bat start`. This installs changed dependencies, backs
   up and migrates the database if needed, and re-applies `APP_PORT` to `web.config`, which the
   copy reset to 8000. If the release added settings, compare `.env` with the new
   `.env.example`.

Limits:

- packages removed from the lock are not uninstalled from `.venv`;
- any `web.config` customization is overwritten by the copy, apart from the port, so re-apply it;
- rollback is manual. Stop the app, copy the previous release back, and restore the
  `data\backups` copy, or the database backup, if a migration ran. Old code may not run on a
  migrated schema.

## 6. Backups, restore and restarts

- **Automatic backups (SQLite):** the app copies the database into `data\backups\` with SQLite's
  online backup API every `APP_BACKUP_INTERVAL_HOURS` (24). It keeps the newest `APP_BACKUP_KEEP`
  (14) automatic and on-request backups and never deletes the deploy scripts' pre-migration
  copies. **System Health** (SUPER_ADMIN) lists them and backs up on request;
  `.venv\Scripts\python -m app.manage backup` does the same from the release folder.
- **Off-server copies:** copy `data\backups\` to another server or share on a schedule (for
  example a Task Scheduler `robocopy`). A copy on the same disk does not survive a disk failure.
- **Oracle:** back up with the DBA procedure; the app does not attempt it.
- **Restore:**
  1. Stop the app.
  2. In the release folder, run
     `.venv\Scripts\python -m app.manage restore --name <file name from data\backups>`. It checks
     that the file is a database of this app, saves the current one as a `pre-restore` backup,
     then replaces it. Every session is signed out and unused set-password links are cancelled,
     because the backup may predate a revocation.
  3. Start the app again.

  A backup from an older release is migrated forward the next time `setup.bat` or
  `service.bat start` runs.
- **Stopping and restarting:**
  - Both modes stop accepting connections and give requests in progress up to 30 seconds
    (`--timeout-graceful-shutdown 30`); WinSW waits up to 60 seconds.
  - Background jobs finish the item they are working on.
  - While the app is down, IIS answers 502. Open pages show "Reconnecting…" and pages opened
    meanwhile show `offline.html`; both continue by themselves once the app is ready again.
- **Maintenance mode:** for planned work, a SUPER_ADMIN switches it on in System Health. Only
  administrators can then use the app; others see the maintenance message. The setting survives
  restarts.

## Logs

- Every setup or service command writes `logs\deploy-<action>-<time>.log`.
- Service output goes to `logs\<APP_SHORT_NAME>.out.log` and `.err.log`, which WinSW rolls.
- In blackbox mode, the output is in the CMD window.

Redact secrets before sharing logs.

## Verification status

Verified on the user's Windows web-app test server, in blackbox mode behind IIS with URL Rewrite,
ARR and an HTTPS binding (2026-12-08):

1. sign-in, the home page and user management over HTTPS through IIS;
2. a direct load and reload of the deep link `/admin/users`;
3. creating a user, then signing in as that user without the administrator menu;
4. `/.env` and `/secrets/app.env` not exposing file contents;
5. with the app window closed, IIS answering 502.3, confirming that IIS only proxies.

Not yet verified on IIS: the `offline.html` 502 page (added after that test). Check it on the test
server by stopping the app and opening the site from another PC (IIS shows detailed errors to
local browsers by default), then confirm that a 503 maintenance answer still arrives as the app's
JSON.

Verified locally on a Windows workstation (not Windows Server) with Windows PowerShell 5.1 and
Python 3.12, using SQLite, in a temporary folder whose path contains spaces and parentheses:

- `deploy\build.bat` produced the folder and zip. Rehearsals were run from the extracted zip,
  which contains only release files: `.env.example`, `.gitignore` and `certs\README.txt`, but no
  `.env`, `secrets`, certificate, `.venv`, `data` or `logs`. The lock includes `oracledb`.
- First preparation:
  - copied `.env` from the server template;
  - generated `secrets\app.env`, whose ACL is limited to SYSTEM, Administrators and the user;
  - created `.venv` with hash checking and checked the configuration;
  - created the database and the administrator. The CLI's `--password-stdin` stood in for the
    interactive prompt.
- A second `setup.bat --no-start` skipped every completed step.
- Startup check:
  - a binary `certs\ca.cer` produced `CONFIGURATION REFUSED` naming `APP_CA_BUNDLE`, and
    `.venv` was untouched;
  - a PEM file passed;
  - deleting `fastapi` from `.venv` triggered an automatic rebuild, after which setup completed.
- Oracle password flow:
  - `.env` held an Oracle URL without a password;
  - the prompt stored the URL-encoded password, including non-ASCII characters, in
    `secrets\app.env` only;
  - the driver was installed, and the connection attempt failed with a DNS error that showed no
    password. `Read-Host` was stubbed; no Oracle server was used.
- `run.bat` served `/`, `/admin/users` and health `live`/`ready` with HTTP 200, and
  `/secrets/app.env` and `/certs/ca.cer` returned only the web UI shell. An earlier rehearsal
  with `APP_PORT=8123` rewrote `web.config` to that port.
- With the app running:
  - `setup.bat` refused because the port was busy;
  - `service.bat status` reported blackbox mode and a healthy app;
  - `service.bat stop` without elevation refused.
- `backend/tests/architecture/test_windows_deployment_assets.py` and
  `backend/tests/unit/test_settings_sources.py` cover:
  - the IIS rule and protections;
  - that the build ships every kit file;
  - that the server template covers the development settings;
  - service XML rendering;
  - `.env`/`secrets` creation and that neither is overwritten;
  - the startup check's exit codes, without leaking a password;
  - database status and password URL;
  - the `secrets\app.env` overlay;
  - the CA bundle and TLS-verify rules;
  - port sync;
  - the blackbox/service guard.

Not yet verified on a server:

- WinSW `install`, `start`, `stop` and `remove` through the Service Control Manager;
- the `NT SERVICE` account switch and its ACLs, including read access on `secrets\`;
- the copy-over update rehearsal;
- the interactive password prompts for Oracle.

Oracle runtime compatibility, backup automation and rollback automation are out of scope.
