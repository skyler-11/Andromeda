"""Audit log module text and limits. Keep user-facing strings here, not inline."""

from typing import Final

MODULE_NAME: Final = "audit"
DETAILS_MAX_LENGTH: Final = 2000
PURGE_INTERVAL_SECONDS: Final = 24 * 60 * 60


class AuditMessages:
    EVENTS_LISTED: Final = "Audit events"
    ACTIONS_LISTED: Final = "Audit actions"


class AuditErrorMessages:
    INVALID_RANGE: Final = "'since' must be earlier than 'until'"


class AuditErrorCodes:
    INVALID_RANGE: Final = "AUDIT_INVALID_RANGE"


class AuditLogEvents:
    PURGED: Final = "audit_purged"
    PURGE_FAILED: Final = "audit_purge_failed"
