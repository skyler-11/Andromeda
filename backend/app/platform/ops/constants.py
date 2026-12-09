"""Text, codes and timings for operations features."""

from typing import Final

# Background job names, as shown on the System Health screen.
JOB_BACKUP: Final = "database_backup"
JOB_CLEANUP: Final = "cleanup"
JOB_MONITOR: Final = "monitor"
# Window for the golden signals that alerts and the Overview use.
SIGNAL_WINDOW_MINUTES: Final = 5

BACKUP_CHECK_SECONDS: Final = 3600
CLEANUP_INTERVAL_SECONDS: Final = 6 * 3600
# Finished sessions (and the browser and address they recorded) are deleted after this long.
FINISHED_SESSION_DAYS: Final = 1
# Used or expired set-password links are deleted after this long.
OLD_LINK_DAYS: Final = 7
MAINTENANCE_MESSAGE_MAX: Final = 500
MAINTENANCE_KEY: Final = "maintenance"


class OpsMessages:
    SYSTEM_STATUS: Final = "System status"
    MAINTENANCE_ON: Final = "Maintenance mode is on"
    MAINTENANCE_OFF: Final = "Maintenance mode is off"
    BACKUPS: Final = "Backups"
    BACKUP_CREATED: Final = "Backup created"
    CLIENT_ERROR_RECORDED: Final = "Error report received"
    CLIENT_METRICS_RECORDED: Final = "Measurements received"
    LOGS: Final = "Server log"
    METRICS: Final = "Metrics"
    ALERTS: Final = "Alerts"
    ALERT_ACKNOWLEDGED: Final = "Alert acknowledged"
    LOG_FILES: Final = "Log files"
    LOGS_PURGED: Final = "Old log files deleted"


class AlertText:
    SUBJECT: Final = "{app} {kind}: {message}"
    RESOLVED: Final = "RESOLVED"
    RESOLVED_BODY: Final = "This problem is no longer detected."
    SINCE: Final = "First detected at {opened} (UTC)."
    ACTION: Final = "Open System Health"
    ERROR_RATE: Final = (
        "{rate:.1%} of requests failed with a server error in the last {minutes} minutes"
    )
    LATENCY: Final = "95% of requests took up to {p95:.0f} ms (slow above {limit} ms)"
    APDEX: Final = "User satisfaction (Apdex) is {apdex:.2f}"
    MEMORY: Final = "The app uses {used:.0f} MB of memory (limit {limit} MB)"
    DB_POOL: Final = "{in_use} of {capacity} database connections are in use"
    DEPENDENCY: Final = "{name} is not responding ({error})"
    JOB_FAILING: Final = "Background job {name} failed ({error})"
    BACKUP_STALE: Final = "No automatic backup in the last {hours} hours"


class OpsErrorMessages:
    MAINTENANCE: Final = "The app is down for maintenance. Try again later"
    BACKUP_UNAVAILABLE: Final = (
        "Backups from the app are only available for a SQLite database file; "
        "back up other databases with their own procedure"
    )
    BACKUP_BUSY: Final = "A backup is already running. Try again in a moment"
    ALERT_NOT_FOUND: Final = "The alert was not found"
    PURGE_CONFIRM: Final = 'Type DELETE in "confirm" to delete permanently'
    INVALID_RANGE: Final = "The start must be before the end"
    LOGS_UNAVAILABLE: Final = "No log file is kept; set APP_LOG_DIR to keep one"


class OpsErrorCodes:
    MAINTENANCE: Final = "MAINTENANCE"
    BACKUP_UNAVAILABLE: Final = "BACKUP_UNAVAILABLE"
    BACKUP_BUSY: Final = "BACKUP_BUSY"
    ALERT_NOT_FOUND: Final = "ALERT_NOT_FOUND"
    PURGE_NOT_CONFIRMED: Final = "PURGE_NOT_CONFIRMED"
    INVALID_RANGE: Final = "INVALID_RANGE"
    LOGS_UNAVAILABLE: Final = "LOGS_UNAVAILABLE"


class OpsAuditActions:
    """Stable audit action names; never rename."""

    MAINTENANCE: Final = "system.maintenance"
    BACKUP: Final = "system.backup"
    ALERT_ACKNOWLEDGED: Final = "system.alert_acknowledged"
    LOGS_EXPORTED: Final = "system.logs_exported"
    LOGS_PURGED: Final = "system.logs_purged"


class OpsLogEvents:
    SLOW_REQUEST: Final = "slow_request"
    HTTP_REQUEST: Final = "http_request"
    CLIENT_ERROR: Final = "client_error"
    ALERT_OPENED: Final = "alert_opened"
    ALERT_RESOLVED: Final = "alert_resolved"
    MONITOR_FAILED: Final = "monitor_failed"
    LOGS_EXPORTED: Final = "logs_exported"
    LOGS_PURGED: Final = "logs_purged"
    BACKUP_CREATED: Final = "backup_created"
    BACKUP_FAILED: Final = "backup_failed"
    BACKUP_PRUNED: Final = "backup_pruned"
    CLEANUP_DONE: Final = "cleanup_done"
    CLEANUP_FAILED: Final = "cleanup_failed"
    MAINTENANCE_CHANGED: Final = "maintenance_changed"
    MAINTENANCE_LOAD_FAILED: Final = "maintenance_load_failed"


class BackupCli:
    CREATED: Final = "Backup written to {path}\n"
    UNAVAILABLE: Final = "Backups need a SQLite database file (APP_DATABASE_URL)\n"
    NOT_FOUND: Final = "No backup named '{name}' in {directory}\n"
    NOT_A_BACKUP: Final = "{path} is not a valid database backup of this app\n"
    CONFIRM: Final = (
        "Stop the app first. This replaces the database with {name}; the current database is "
        "saved as a pre-restore backup first.\nType RESTORE to continue: "
    )
    CANCELLED: Final = "Restore cancelled; nothing changed\n"
    RESTORED: Final = (
        "Restored {name}. The previous database was saved as {safety}.\n"
        "Every session was signed out and unused set-password links were cancelled. Changes "
        "made after the backup, including password changes, are gone.\n"
    )
