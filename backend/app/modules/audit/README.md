# Audit log module (`audit`)

Records who did what and when, and lets administrators review it.

- **Enable:** add `audit` to `APP_MODULES` (for example `APP_MODULES=audit`) and restart.
- **Setting:** `AUDIT_RETENTION_DAYS` (default 365; `0` keeps events forever). Expired events are
  deleted once at startup and then daily.
- **API:** `GET /api/v1/audit/events` (filters and pagination) and `GET /api/v1/audit/actions`,
  for `ADMIN` and `SUPER_ADMIN`. See `CONTRACT.md` section 9.
- **Storage:** table `audit_events` (central Alembic history). It exists whether or not the
  module is enabled; disabling the module keeps stored events.

## How events get recorded

The platform defines `AuditEvent` and the `AuditRecorder` interface in `app/platform/audit.py`.
Without this module, events go to a `NullAuditRecorder` and are discarded. With it enabled,
`DatabaseAuditRecorder` adds each event to the **caller's database session**. The event therefore
commits or rolls back with the change it describes: a failed change leaves no audit row, and a
committed change always has one. Each row also stores the request ID and client IP of the
request that caused it.

The platform records sign-in success and failure, sign-out, account lockout, refresh-token reuse,
password changes, and administrator user changes. Action names are listed in `CONTRACT.md`.

## Recording events from an app feature

```python
from typing import Annotated
from fastapi import Depends
from app.platform.audit import AuditEvent, AuditRecorder, get_audit_recorder

Audit = Annotated[AuditRecorder, Depends(get_audit_recorder)]


def approve(request_id: int, user: CurrentUser, session: DbSession, audit: Audit) -> ...:
    ...  # change data in `session`
    audit.record(
        session,
        AuditEvent(
            action="leave.approve",
            actor_id=user.user_id,
            actor_username=user.username,
            target_type="leave_request",
            target_id=str(request_id),
            details={"days": 3},
        ),
    )
    session.commit()
```

Use stable `area.verb` action names; reports and filters depend on them. Never put passwords,
tokens or personal data that is not needed for the investigation in `details`. Details longer than
2,000 characters are clipped. On Oracle, `VARCHAR2(2000 CHAR)` is also bounded by the 4,000-byte
limit, so very long non-ASCII details may need a shorter text.
