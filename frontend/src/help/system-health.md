# System health and backups

**Control Center → System health** is for super administrators. Each section loads when
you open it; **Refresh** loads it again and *Updated* shows when.

## Overview

- **Last 5 minutes:** requests per minute, error rate, response time (95th percentile) and
  **Apdex**, a score from 0 to 1 for how many responses felt fast: *Good* above 0.85, *Fair*
  above 0.70, otherwise *Poor*. The value for the last hour is underneath. These numbers refresh
  every 15 seconds while the page is open; pages like this one are not counted.
- **Open alerts:** a banner appears while the monitor has an open alert; **Review alerts** opens
  the Alerts section.
- Version, uptime, environment and the database (up or down, with its response time), plus
  summaries linking to health checks, maintenance and backups.

## Health checks

- **Dependencies:** outside systems the app relies on, such as the database and the mail server,
  with whether each is up, how long it took to answer and when it was checked. *Critical* ones
  stop the app from working; **Check now** checks them all again.
- **Background jobs:**
  - **OK**: the last run succeeded.
  - **Failing**: the last run failed after an earlier success; the last error is shown.
  - **Running**: a run is in progress.
  - **Not run yet**: the job has not run since the server started.

## Maintenance

Turn maintenance mode on or off and manage the message shown to users. See **Maintenance mode**
in Help for the confirmation and message-saving behavior.

## Alerts

The monitor checks the server about every 15 seconds and opens an alert when something needs
attention: many errors, slow responses, a low Apdex, high memory, a busy database connection pool,
a dependency that is down, a failing background job or an overdue backup. An alert resolves by
itself once the problem stops.

Show **Open** alerts (the default) or **All**, including resolved ones. **Acknowledge** tells
other administrators that someone is looking into it. The note at the bottom says who is emailed
about alerts; emails need the server's `APP_ALERT_EMAILS` setting and the email module.

## Performance

- Charts of the last hour: requests and server errors per minute, response times, and the
  server's memory, CPU and database connections. A sentence under each chart gives the key
  numbers.
- **Runtime:** what the server process is using right now.
- **API timings:** request counts and response times per API route since the server last started.
  Most requests should be well under a second; a slow 95th percentile (one second or more) is
  highlighted.
- **Web Vitals:** how fast each page feels in people's browsers (loading, responsiveness and
  layout stability), rated *Good*, *Needs work* or *Poor*. Values appear after people have used
  the app.

## Errors

The most recent server errors, with a **request ID**. Open the request ID to see every log line of
that request in **Logs**, or copy it for whoever runs the server.

## Logs

The end of the server's log file, newest first. Choose the lowest **Level** to show (Info and
above by default), search for any text, or enter a **Request ID** to see only one request's
lines; selecting a request ID in the table does the same. Open a line to see all of its details,
including the full error trace. **Auto-refresh** reloads the lines every 10 seconds while the section
is open.

- **Live** shows new lines as the server writes them. **Pause** holds them back while you read;
  **Resume** adds them. If the live connection cannot start (some proxies hold it back), the section
  says so and refreshes every few seconds instead.
- **Export** downloads the lines between two times (your local time) from every log file, as a
  spreadsheet (CSV) or JSON Lines.

If the server only logs to its console (`APP_LOG_DIR` was set blank), the section says so: whoever
runs the server can set `APP_LOG_DIR` to a folder to write a log file the viewer can read.

When the app shows you a **Reference** after something failed, that is the request ID to look for
here.

## Backups

The database is backed up automatically (every 24 hours by default) and the newest backups are
kept. **Back up now** makes an extra backup, for example before a risky change. If a backup is
already running, wait and try again.

For databases that are not stored in a single file, backups follow the database's own procedure
instead, and this section says so.

## Retention

The server's log files, with the one being written marked *Active*. Old data is deleted in three
steps, so nothing goes by accident:

1. Choose a date: everything before the start of that day goes.
2. Review what will be deleted. You can export it first.
3. Type `DELETE` and select **Delete**. This cannot be undone.

**Delete old log files** removes rotated log files; the active file is never deleted. With the
audit log turned on, **Delete old audit events** does the same for the audit trail, and the
deletion itself is recorded in the audit log.

## Restoring a backup

Restoring is done on the server, not in the browser:

1. Stop the app.
2. In the release folder, run `.venv\Scripts\python -m app.manage restore --name <file>` with the
   backup's file name. The current database is first saved as a *Before restore* backup.
3. Start the app again.

Everyone must sign in again afterwards, and changes made after the backup are lost.
