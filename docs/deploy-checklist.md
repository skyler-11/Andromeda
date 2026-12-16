# Windows/IIS deploy checklist

A tick-list for installing or updating a release with the Windows kit. The full procedure and the
reasons behind each step are in [windows-iis-deployment.md](windows-iis-deployment.md); the
operator quick card is `README.txt` in every release. Copy this list into the change record and
tick it as you go.

In the commands below:

- `D:\Apps\myapp` is the installed release folder (the IIS site's physical path);
- `<port>` is `APP_PORT` from `.env` (default 8000), `<host>` is the HTTPS host name users open,
  and `<APP_SHORT_NAME>` is the value in `.env`;
- the API prefix is `/api/v1` (`APP_API_PREFIX`).

Run server commands in a command prompt in `D:\Apps\myapp` unless stated otherwise; service
commands need an elevated prompt. Never paste the contents of `.env`, `secrets\app.env` or any
log into a ticket or chat without redacting it.

> **Verification status.** The blackbox mode behind IIS is verified on a Windows test server.
> Service mode, the copy-over update and the rollback below have **not** been rehearsed on a
> server, and Oracle has not been validated against a real database. Rehearse on a test server
> before the first production update.

## 1. Before: build machine

- [ ] Every check in `AGENTS.md` passes on the commit being released, and CI is green, including
      the `audit` job (or the advisory has a recorded exception; see `SECURITY.md`).
- [ ] Release notes read: the `CHANGELOG.md` (app) and `ANDROMEDA_CHANGELOG.md` (template)
      entries between the installed version and this one. Note anything marked **Breaking** or
      **Upgrading**, new or changed settings, and new modules. The installed versions are in
      `https://<host>/api/v1/meta` (`version`, `platformVersion`) or the old `bundle.json`.
- [ ] Built with `deploy\build.bat` from a clean checkout. The release folder name has **no**
      `-dirty` suffix, and `bundle.json` shows the expected `appVersion` and `commit`.
- [ ] Migrations reviewed: list the new files in `backend\app\migrations\versions\` since the
      installed release and read each `upgrade()`. Confirm that nothing drops or rewrites data
      unexpectedly.
- [ ] **Oracle only:** generate the SQL for the DBA on the build machine, in `backend`
      (PowerShell). The script connects to nothing:

      ```powershell
      $env:APP_DATABASE_URL = 'oracle+oracledb://'
      uv run alembic upgrade <installed_revision>:head --sql
      ```

      `<installed_revision>` is the value of `SELECT version_num FROM alembic_version` on the
      target schema (ask the DBA). Without it, the SQL starts from an empty schema. The SQL targets
      Oracle 19; add `-x oracle_version=23` for 23 or later. Agree with the DBA whether they apply
      the reviewed SQL themselves or let the setup scripts migrate after their backup.

## 2. Before: server

- [ ] Change window agreed and users told. For planned work, a SUPER_ADMIN can switch on
      **Maintenance mode** in System Health first; only administrators can then use the app.
- [ ] Prerequisites still hold: Python 3.12+ x64 (all users for a service); access to PyPI or the
      pip index if `requirements.lock.txt` changed; for a service, `WinSW-x64.exe` next to
      `service.bat`.
- [ ] **Database backup.**
  - SQLite: `.venv\Scripts\python -m app.manage backup`, or **Back up now** in System Health.
    The setup scripts also copy the database to `data\backups\` before migrating. Copy
    `data\backups\` off the server.
  - Oracle: back up with the DBA's approved procedure. The scripts will ask you to type `MIGRATE`
    before migrating; do not type it until that backup is confirmed.
- [ ] `.env` and `secrets\` copied to an access-controlled location.
- [ ] The previous release (zip or folder) kept for rollback.
- [ ] **Settings checked** (`.env` holds settings; `secrets\app.env` holds keys and passwords and
      overrides `.env`):
  - [ ] `.env` compared with the new release's `.env.example`; added settings copied in. For
        example `fc /n .env "<new release folder>\.env.example"`.
  - [ ] `AUTH_SECRET_KEY` is in `secrets\app.env` (generated on the first setup), at least 32
        characters, and not set in `.env`. Check without printing it (PowerShell, in the folder):

        ```powershell
        Select-String -Path secrets\app.env -Pattern '^AUTH_SECRET_KEY=.{32,}' -Quiet   # True
        Select-String -Path .env -Pattern '^AUTH_SECRET_KEY=.+' -Quiet                  # False
        ```

        Production refuses to start without it. Do not rotate it as part of a release.
  - [ ] `APP_PUBLIC_URL` is the `https://` address users open (`https://<host>`), or empty if the
        email module is off. Production refuses an `http://` value. Set-password emails and alert
        emails link to it.
  - [ ] `APP_ENVIRONMENT=production`, `AUTH_COOKIE_SECURE=true`, `APP_RATE_LIMIT_ENABLED=true`,
        `APP_TLS_VERIFY=true` and `AUTH_LOCKOUT_THRESHOLD` above 0. The startup check refuses
        unsafe values.
  - [ ] `APP_PORT`, `APP_SHORT_NAME` and `APP_NAME` unchanged, unless the change is planned.
        `APP_SHORT_NAME` names the service, its account, the log file and the cookie names, so
        changing it is a reinstall and signs everyone out.
  - [ ] `APP_LOG_DIR`: the server template sets `logs`. It also **defaults** to `logs` when the
        line is missing (see `ANDROMEDA_CHANGELOG.md`, "The log file is on by default"); a blank
        `APP_LOG_DIR=` logs to the console only, and System Health → Logs then has no file. A
        relative path resolves against `D:\Apps\myapp`, where both modes start. `setup.bat`,
        `service.bat install` and `service.bat start` print the resolved `Log file:` path, or a
        warning when `APP_LOG_DIR` is blank. The process needs write access:
    - blackbox: the user running `setup.bat`;
    - service: `service.bat install` grants `NT SERVICE\<APP_SHORT_NAME>` modify on
      `D:\Apps\myapp\logs` only. For any other folder, grant it yourself, for example
      `icacls "E:\Logs\myapp" /grant "NT SERVICE\<APP_SHORT_NAME>:(OI)(CI)(M)"`.

      The startup check does not test log-folder access; step 4 does.
  - [ ] Modules in `APP_MODULES` as intended. `email` needs `EMAIL_SMTP_HOST` and
        `EMAIL_FROM_ADDRESS`; the scripts ask once for an SMTP password if
        `EMAIL_SMTP_USERNAME` is set.

## 3. During

| Step | Blackbox | Service (elevated) |
| --- | --- | --- |
| Stop | Ctrl+C or close the CMD window | `service.bat stop` |
| Remove stale code | Delete `app\` and `static\` | Delete `app\` and `static\` |
| Copy | Copy the new release's files over the folder | Same |
| Start | `setup.bat` | `service.bat start` |

- [ ] Stopped. Requests in progress get up to 30 seconds; IIS answers 502 meanwhile, which users
      see as the "We'll be right back" page (`offline.html`). On the first update that adds this
      file, grant the app pool read on it:
      `icacls "D:\Apps\myapp\offline.html" /grant "IIS AppPool\<pool>:(R)"`.
- [ ] `app\` and `static\` deleted, then the new release copied over. `.env`, `secrets\`,
      `certs\`, `.venv`, `data\`, `logs\` and `service\` are not in a release and are kept.
- [ ] Started, and the output read:
  - `Database is up to date.` means no migration ran, which makes rollback simpler;
  - `Database backed up to ...\data\backups\<name>-<stamp>.db` names the pre-migration copy.
    Record that file name;
  - for Oracle, type `MIGRATE` only after the DBA backup is confirmed;
  - `CONFIGURATION REFUSED` names the setting to fix in `.env` or `secrets\app.env`;
  - service: `start` waits up to 90 seconds for `/health/live` and `/health/ready` and stops the
    service again if it is not healthy.
- [ ] Any `web.config` customization re-applied. The copy overwrote it; the scripts re-apply only
      `APP_PORT`.
- [ ] The deploy transcript `logs\deploy-<action>-<time>.log` kept with the change record.

## 4. Verify

- [ ] On the server: `curl.exe -s http://127.0.0.1:<port>/api/v1/health/live` and
      `curl.exe -s http://127.0.0.1:<port>/api/v1/health/ready` succeed. `ready` reports
      `"database":"up"`. In PowerShell, type `curl.exe`; plain `curl` is a different command. In
      service mode, `service.bat status` shows the state and whether the app answers.
- [ ] Through IIS: `https://<host>/api/v1/health/ready` succeeds, and `https://<host>/api/v1/meta`
      shows the expected `version`, `platformVersion` and `modules`.
- [ ] Sign in over HTTPS in a current browser such as Edge, as an administrator.
- [ ] Deep link: open `https://<host>/admin/users`, then reload the page. It shows the page, not
      an IIS error.
- [ ] System Health (SUPER_ADMIN):
  - **Overview** shows the expected version and the database up, and **Alerts** has no new
    alerts;
  - **Backups** lists the pre-migration copy if a migration ran;
  - **Logs** shows lines from the last few minutes, which proves `APP_LOG_DIR` is writable.
- [ ] Logs:
  - `logs\<APP_SHORT_NAME>.log` exists and is growing;
  - service mode: `logs\<APP_SHORT_NAME>.out.log` and `.err.log` show no startup errors;
  - search for errors, for example
    `Select-String -Path logs\<APP_SHORT_NAME>.log -Pattern '"level": "(error|critical)"'`.
- [ ] First deployment on this server, with the `audit` module on: sign in from another PC; the
      **Audit log** entry's client IP is that PC, not `127.0.0.1`.
- [ ] Maintenance mode switched off, if it was switched on.

## 5. Rollback

An app rollback is **not** a database rollback. Decide which one you need from the step 3 output.

**App only:** no migration ran (`Database is up to date.`).

1. Stop the app (`service.bat stop`, or close the window).
2. Delete `app\` and `static\`, copy the previous release back, and restore `.env` or `secrets\`
   from the step 2 copy if they were changed.
3. Start with `setup.bat` or `service.bat start`, then repeat step 4.

**App and database:** a migration ran. Old code may not run on a migrated schema, and the kit has
no downgrade step.

- **SQLite:**
  1. Stop the app.
  2. Copy the previous release back, as above.
  3. Restore the pre-migration copy recorded in step 3:
     `.venv\Scripts\python -m app.manage restore --name <name>-<stamp>.db`.
     It saves the current database as a `pre-restore` backup first.
  4. Start, then repeat step 4.

  Everything written since the deploy is lost, every session is signed out and unused
  set-password links are cancelled.
- **Oracle:** the DBA restores the schema with their approved procedure, or applies reviewed
  reverse SQL. Then copy the previous release back and start it.

Rollback limits:

- **Not rehearsed:** rollback is manual and has not been rehearsed on a server.
- **Packages:** packages that only the newer lock added stay in `.venv`; the previous lock's
  versions are reinstalled when it differs.
- **Data:** data created after the deploy is lost by a database restore. Export anything needed
  first.
- **Configuration:** a changed `APP_SHORT_NAME` or `APP_PORT` must be changed back in `.env`.
  A service installed under a new name must be removed (`service.bat remove`) and reinstalled
  under the old one.
