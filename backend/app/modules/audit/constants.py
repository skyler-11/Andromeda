"""Audit log module text and limits. Keep user-facing strings here, not inline."""

from typing import Final

MODULE_NAME: Final = "audit"
DETAILS_MAX_LENGTH: Final = 2000
PURGE_INTERVAL_SECONDS: Final = 24 * 60 * 60
# Larger exports must be narrowed with filters; keeps memory and Excel's limits in check.
EXPORT_MAX_ROWS: Final = 100_000
PURGE_CONFIRM_WORD: Final = "DELETE"
EXPORT_COLUMNS: Final = (
    "occurredAt",
    "action",
    "outcome",
    "actorId",
    "actorUsername",
    "targetType",
    "targetId",
    "requestId",
    "clientIp",
    "details",
)


class AuditMessages:
    EVENTS_LISTED: Final = "Audit events"
    ACTIONS_LISTED: Final = "Audit actions"
    PURGED: Final = "Audit events deleted"


class AuditErrorMessages:
    INVALID_RANGE: Final = "'since' must be earlier than 'until'"
    TOO_MANY: Final = "More than {limit} events match; narrow the filters and export again"
    PURGE_CONFIRM: Final = 'Type DELETE in "confirm" to delete permanently'
    PURGE_FUTURE: Final = "The cut-off cannot be in the future"


class AuditErrorCodes:
    INVALID_RANGE: Final = "AUDIT_INVALID_RANGE"
    TOO_MANY: Final = "AUDIT_EXPORT_TOO_LARGE"
    PURGE_NOT_CONFIRMED: Final = "AUDIT_PURGE_NOT_CONFIRMED"
    PURGE_FUTURE: Final = "AUDIT_PURGE_FUTURE"


class AuditCardText:
    FAILED_SIGN_INS: Final = "Failed sign-ins (24 h)"
    FAILED_SIGN_INS_HINT: Final = "Wrong passwords, unknown or locked accounts"


class AuditActions:
    """Stable audit action names; never rename."""

    EXPORTED: Final = "audit.exported"
    PURGED: Final = "audit.purged"


class AuditLogEvents:
    PURGED: Final = "audit_purged"
    PURGE_FAILED: Final = "audit_purge_failed"
