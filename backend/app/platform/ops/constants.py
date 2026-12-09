"""Text, codes and timings for operations features."""

from typing import Final

# Background job names, as shown on the System Health screen.
JOB_BACKUP: Final = "database_backup"
JOB_CLEANUP: Final = "cleanup"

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
    LOGS: Final = "Server log"


class OpsErrorMessages:
    MAINTENANCE: Final = "The app is down for maintenance. Try again later"
    BACKUP_UNAVAILABLE: Final = (
        "Backups from the app are only available for a SQLite database file; "
        "back up other databases with their own procedure"
    )
    BACKUP_BUSY: Final = "A backup is already running. Try again in a moment"


class OpsErrorCodes:
    MAINTENANCE: Final = "MAINTENANCE"
    BACKUP_UNAVAILABLE: Final = "BACKUP_UNAVAILABLE"
    BACKUP_BUSY: Final = "BACKUP_BUSY"


class OpsAuditActions:
    """Stable audit action names; never rename."""

    MAINTENANCE: Final = "system.maintenance"
    BACKUP: Final = "system.backup"


class OpsLogEvents:
    SLOW_REQUEST: Final = "slow_request"
    HTTP_REQUEST: Final = "http_request"
    CLIENT_ERROR: Final = "client_error"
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
