# System health and backups

**System health** in the *Administration* section is for super administrators. Each tab loads when
you open it; **Refresh** loads it again and *Updated* shows when.

## Overview

Version, uptime, environment and the database (up or down, with its response time), the
maintenance switch, the latest backup, and the **background jobs**:

- **OK**: the last run succeeded.
- **Failing**: the last run failed after an earlier success; the last error is shown.
- **Running**: a run is in progress.
- **Not run yet**: the job has not run since the server started.

## Performance

Request counts and response times per API route since the server last started. Most requests
should be well under a second; a slow 95th percentile (one second or more) is highlighted.

## Errors

The most recent server errors, with a **request ID**. Open the request ID to see every log line of
that request in **Logs**, or copy it for whoever runs the server.

## Logs

The end of the server's log file, newest first. Choose the lowest **Level** to show (Info and
above by default), search for any text, or enter a **Request ID** to see only one request's
lines; selecting a request ID in the table does the same. Open a line to see all of its details,
including the full error trace. **Auto-refresh** reloads the lines every 10 seconds while the tab
is open.

If the server only logs to its console, the tab says so: whoever runs the server can set
`APP_LOG_DIR` to write a log file the tab can read.

When the app shows you a **Reference** after something failed, that is the request ID to look for
here.

## Backups

The database is backed up automatically (every 24 hours by default) and the newest backups are
kept. **Back up now** makes an extra backup, for example before a risky change. If a backup is
already running, wait and try again.

For databases that are not stored in a single file, backups follow the database's own procedure
instead, and this tab says so.

## Restoring a backup

Restoring is done on the server, not in the browser:

1. Stop the app.
2. In the release folder, run `.venv\Scripts\python -m app.manage restore --name <file>` with the
   backup's file name. The current database is first saved as a *Before restore* backup.
3. Start the app again.

Everyone must sign in again afterwards, and changes made after the backup are lost.
