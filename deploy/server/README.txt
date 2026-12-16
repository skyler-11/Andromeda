DEPLOYMENT BUNDLE  -  operator quick card
========================================

This folder is one complete release: the API (app\), the built web UI (static\), pinned
dependencies, web.config for IIS and three scripts. bundle.json records the version and commit.
One process serves both the web UI and the API on loopback; IIS only proxies to it.

  Browser --HTTPS--> IIS (this folder's web.config) --> 127.0.0.1:<APP_PORT> --> web UI + API

Pick ONE way to run it:

  BLACKBOX (CMD window)   setup.bat, then run.bat        trials, test servers
  WINDOWS SERVICE         service.bat install / start    survives logoff and reboot

Do not mix them in one folder: once installed as a service, setup.bat and run.bat refuse to run
until you use service.bat remove.

Prerequisites
-------------
- Windows Server 2016+ (IIS 10), or Windows 10/11 for a local trial.
- Python 3.12+ x64. For the service, install it "for all users" (e.g. C:\Program Files\Python312).
- Access to PyPI or your pip index/proxy on the first run and after dependency changes.
- Service only: WinSW-x64.exe v2.14.2 next to service.bat (from
  https://github.com/winsw/winsw/releases/tag/v2.14.2; the SHA-256 is checked).
- IIS only: URL Rewrite 2.x and ARR 3.x, with ARR "Enable proxy" turned on
  (IIS Manager > server > Application Request Routing Cache > Server Proxy Settings).

Copy this folder to a permanent local path, e.g. D:\Apps\myapp. The port, app name and service
name come from APP_PORT, APP_NAME and APP_SHORT_NAME in .env (created on the first run).

What lives where (none of these are in a release, so updates never overwrite them):
  .env              settings only (copied from .env.example on the first run)
  secrets\app.env   passwords and keys: the generated AUTH_SECRET_KEY and, for Oracle, the
                    database URL with its password. Overrides .env. Restricted to admins.
  certs\            your corporate CA (PEM) for outbound HTTPS; see certs\README.txt
  data\  logs\      SQLite database and backups; deploy and service logs
  .venv\            Python environment (rebuilt automatically if it breaks)
Never share .env, secrets\ or data\.

Oracle: set APP_DATABASE_URL in .env WITHOUT the password, e.g.
  oracle+oracledb://app_user@db-host:1521/?service_name=APPDB
setup.bat / service.bat asks for the password once and stores it in secrets\app.env.

Email (APP_MODULES=email): set EMAIL_SMTP_HOST, EMAIL_FROM_ADDRESS and, if the relay needs a
login, EMAIL_SMTP_USERNAME in .env. The scripts ask for the SMTP password once and store it in
secrets\app.env. Passwords containing "${" cannot be stored in .env files; choose another.


A. BLACKBOX MODE (runs in a CMD window)
---------------------------------------
1. Double-click setup.bat (or run it from a command prompt). It:
     - creates .env from .env.example and generates secrets\app.env (an existing one is
       never overwritten);
     - creates .venv and installs the pinned dependencies;
     - checks the configuration. A configuration problem stops with "CONFIGURATION REFUSED"
       (fix .env); a broken .venv is rebuilt automatically;
     - backs up and migrates the database (asks for an Oracle password once if needed);
     - asks for the first administrator's password (user "admin") on a new database;
     - serves the app on http://127.0.0.1:<APP_PORT>/ (default 8000) in that window.
2. Keep the window open. Ctrl+C or closing it stops the app.
3. Next time, double-click run.bat (no install steps).


B. WINDOWS SERVICE MODE
-----------------------
From an elevated command prompt ("Run as administrator") in this folder:

  service.bat install      prepare everything, install the service, type START to start it
  service.bat status       service state and whether the app answers
  service.bat stop | start | restart
  service.bat remove       uninstall; files, .env and data are kept

The service is named after APP_SHORT_NAME, runs as its own virtual account
(NT SERVICE\<APP_SHORT_NAME>), starts automatically (delayed) and restarts after a crash.
Service output goes to logs\. If .venv was built from a per-user Python, add
--python "C:\Program Files\Python312\python.exe" to service.bat install.


C. PUT IIS IN FRONT (either mode)
---------------------------------
1. Create (or edit) the IIS site and set its PHYSICAL PATH to THIS folder. Its web.config is
   ready: it proxies everything to 127.0.0.1:<APP_PORT>. There is nothing else to publish.
2. Give the app pool read access to this folder (not recursive, so .env and data stay private):
     icacls "D:\Apps\myapp" /grant "IIS AppPool\<pool name>:(RX)"
     icacls "D:\Apps\myapp\web.config" /grant "IIS AppPool\<pool name>:(R)"
     icacls "D:\Apps\myapp\offline.html" /grant "IIS AppPool\<pool name>:(R)"
   offline.html is the "We'll be right back" page IIS shows instead of its raw 502 error while
   the app is stopped or updating; it retries every 15 seconds.
   The yellow "Cannot verify access" in IIS Manager > Test Settings is normal for app-pool
   identities and is not an error.
3. Add the HTTPS binding with a certificate that matches the host name.
4. Check http://127.0.0.1:<APP_PORT>/ on the server first, then the HTTPS site in Edge.
   (Internet Explorer is not supported.)

What the IIS error code means:
  403.14  web.config is not in the site's physical path (IIS points at the wrong folder).
  404.x   ARR "Enable proxy" is off, or the URL is blocked on purpose (.env, .venv).
  500.19  URL Rewrite is not installed, or a web.config section is locked on this server.
  502.3   The app is not running: start run.bat or service.bat start. Users see offline.html;
          if they see the raw IIS page instead, offline.html is missing or the app pool cannot
          read it (step 2).

System Health > Logs says "Live view unavailable, refreshing every few seconds":
  ARR holds back streamed responses until its buffer fills. The log page still works by polling.
  For the live view, set IIS Manager > server node > Application Request Routing Cache >
  Server Proxy Settings > "Response buffer threshold (KB)" to 0. This is a server-wide setting;
  agree it with whoever runs the server.


UPDATE TO A NEW RELEASE
-----------------------
1. Stop the app: close the CMD window, or  service.bat stop.
2. Delete the old app\ and static\ folders, then copy the new release's files over this folder.
   Your .env, secrets\, certs\ (except its README), .venv, data\, logs\ and service\ are not
   in the release, so they are kept.
3. Start again: setup.bat (blackbox) or service.bat start (service). Both install changed
   dependencies, back up a SQLite database to data\backups\ when migrations are pending,
   migrate, and (service) wait until the app is healthy.
Roll back: stop, copy the previous release back, restore the data\backups copy if a migration ran.


BACKUPS AND RESTORE (SQLite)
----------------------------
The app backs up a SQLite database to data\backups\ every 24 hours and keeps the newest 14
(APP_BACKUP_* in .env). System Health (SUPER_ADMIN) lists them and can back up on request; the
same from this folder:  .venv\Scripts\python -m app.manage backup
Copy data\backups\ to another server or share regularly: a backup on the same disk does not
survive a disk failure. Oracle databases are backed up with the DBA procedure instead.
To restore:
1. Stop the app: close the CMD window, or  service.bat stop.
2. In this folder:  .venv\Scripts\python -m app.manage restore --name <file name from data\backups>
   It checks the file, saves the current database as a pre-restore backup, then replaces it.
   Everyone must sign in again, and changes made after the backup are lost.
3. Start again: run.bat or service.bat start.
Stopping: the app lets requests in progress finish for up to 30 seconds. While it is stopped,
IIS answers 502: open pages show "Reconnecting..." and newly opened ones the offline page, and
both continue by themselves once the app is back.


Troubleshooting
---------------
- Each setup/service command writes logs\deploy-<action>-<time>.log; service output is in logs\.
- "Port ... in use": another window or the service is already serving the app.
- "CONFIGURATION REFUSED": the message names the setting to fix in .env or secrets\app.env.
- Every administrator locked out: in this folder run
    .venv\Scripts\python -m app.manage unlock --username <name>
- Rate limits and lockout use the client address. With the audit module on, an entry's client IP
  must be the user's PC, not 127.0.0.1; otherwise check the ARR proxy settings.
- Never share .env, secrets\ or data\; redact secrets from logs before sharing.
