# Shared calendar

The optional `calendar` module provides one shared, date-only calendar. It does not execute
scheduled jobs or send reminders. All signed-in users can read event titles and descriptions;
do not put confidential information in them. Administrators and super administrators can add,
edit and delete events, manage individual annual occurrences, and set the shared working week.

## Enable

Apply the central Alembic migrations before starting the updated application, then add `calendar`
to `APP_MODULES` (for example `APP_MODULES=audit,calendar`). The default module list remains
empty. Disabling the module removes its routes and navigation but keeps its database tables and
data. Follow the normal backup and deployment procedures before migrating a deployed database.
Downgrading the calendar migration drops its tables and **deletes calendar data**; restoring an
application version alone does not restore that data.

Open **Calendar** after signing in. Administrators can use **Recurring events** to find and restore
even a deleted occurrence. Shared changes are retrieved when the page loads and periodically
while open (normally every 30 seconds; browsers may delay background tabs).

## Dates and recurrence

- Events cover one or more whole calendar dates, inclusively, up to 366 days. Dates do not have a
  time zone or time of day; the initially displayed month is based on UTC.
- An annually recurring event repeats its start and end month/day from its initial year. Ranges
  may cross New Year. If either endpoint is February 29, an occurrence exists only when that
  endpoint is valid in its respective year.
- Administrators may change or delete one occurrence, or the entire series. A series date or
  recurrence cannot change while it has exceptions: restore those exceptions first. Deleting a
  series deletes its exceptions too. An edited occurrence keeps its own fields even if the
  series title or description later changes.
- Monday through Friday are initially working days. The shared week can be changed to any
  combination. An event marked non-working makes its covered dates non-working in the calendar.
  The calendar does not automatically affect other features or scheduled jobs.

Every write requires an administrator session and CSRF protection. Event and week versions
prevent a stale editor from silently overwriting a newer change. Working-day drafts retain their
original version during polling. If restoring an exception conflicts, choose **Refresh**, review
the current list, and restore only if the change is still appropriate. Writes
are recorded by the audit provider when the audit module is enabled. API ranges are limited to
62 days and explicitly reject an excessive result set rather than returning incomplete data;
see [the API contract](../../../../CONTRACT.md#calendar-calendar). SQLite migration and API tests
do not establish Oracle or PostgreSQL compatibility; test those databases in an authorized
environment before relying on them.
