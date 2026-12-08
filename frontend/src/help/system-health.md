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

The most recent server errors, with a **request ID** you can copy. Give it to whoever runs the
server: they can find the full details in the server log with it.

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
