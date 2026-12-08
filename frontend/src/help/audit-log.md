# Audit log

Open **Audit log** in the *Administration* section to see who did what and when, newest first:
sign-ins (including failed ones), password changes and administrator actions on accounts.

## Finding events

Narrow the list with the filters; changing a filter returns to the first page.

- **Action**: one kind of event, for example a failed sign-in.
- **Outcome**: *Success* or *Failure*.
- **Actor**: the username that acted.
- **From** and **To**: a date range. The start date must be on or before the end date.

Use **Clear filters** to see everything again.

## Event details

**Details** shows everything recorded for an event, including the **request ID**. Copy it when
reporting a problem: support can find the matching server log entries with it.

Old events are removed automatically after the retention period (365 days by default).
