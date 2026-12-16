"""Text for platform responses, errors and logs. Keep user-facing strings here, not inline."""

from typing import Final

REQUEST_ID_HEADER: Final = "X-Request-ID"


class Messages:
    OK: Final = "OK"
    LIVE: Final = "Service is running"
    READY: Final = "Service is ready"
    NOT_READY: Final = "Service is not ready"
    META: Final = "Application metadata"
    DASHBOARD: Final = "Dashboard"


class ErrorMessages:
    INTERNAL: Final = "An unexpected error occurred"
    VALIDATION: Final = "The request is invalid"
    NOT_FOUND: Final = "The requested resource was not found"
    METHOD_NOT_ALLOWED: Final = "The request method is not allowed"
    BODY_TOO_LARGE: Final = "The request body is too large"
    URL_TOO_LONG: Final = "The request address is too long"
    RATE_LIMITED: Final = "Too many requests. Wait a moment and try again"
    DATABASE_UNAVAILABLE: Final = "The service is busy or its database is unavailable. Try again"


class ErrorCodes:
    INTERNAL: Final = "INTERNAL_ERROR"
    VALIDATION: Final = "VALIDATION_FAILED"
    HTTP: Final = "HTTP_ERROR"
    NOT_READY: Final = "NOT_READY"
    BODY_TOO_LARGE: Final = "BODY_TOO_LARGE"
    URL_TOO_LONG: Final = "URL_TOO_LONG"
    RATE_LIMITED: Final = "RATE_LIMITED"
    DATABASE_UNAVAILABLE: Final = "DATABASE_UNAVAILABLE"


class SettingsErrors:
    PUBLIC_URL_SCHEME: Final = "APP_PUBLIC_URL must start with https:// (or http:// for local use)"
    REFUSED: Final = "Unsafe production configuration:\n  - {problems}"
    COOKIE_NOT_SECURE: Final = "AUTH_COOKIE_SECURE must be true (users sign in over HTTPS)"
    RATE_LIMIT_OFF: Final = "APP_RATE_LIMIT_ENABLED must be true"
    MEMORY_DATABASE: Final = "APP_DATABASE_URL points to an in-memory database; data would be lost"
    PUBLIC_URL_HTTP: Final = (
        "APP_PUBLIC_URL must use https:// so emailed links are not sent in clear"
    )
    LOCKOUT_OFF: Final = "AUTH_LOCKOUT_THRESHOLD must be greater than 0"
    ALERT_EMAIL: Final = "APP_ALERT_EMAILS contains an address that is not valid"
    THICK_MODE_NOT_ORACLE: Final = "APP_DB_ORACLE_THICK_MODE needs an oracle+oracledb:// database"


class DatabaseErrors:
    NO_ORACLE_CLIENT: Final = (
        "APP_DB_ORACLE_THICK_MODE is on but no Oracle Instant Client was found. Install it, or "
        "set APP_DB_ORACLE_CLIENT_DIR to its folder. Searched: {searched}"
    )
    READ_ONLY: Final = "This database connection is read-only; refused: {statement}"


class ModuleErrors:
    UNKNOWN: Final = "Unknown module(s) in APP_MODULES: {names}. Available: {available}"
    DUPLICATE: Final = "Module '{name}' is listed more than once in APP_MODULES"
    MISSING_PREREQUISITE: Final = "Module '{name}' requires module(s) {missing} to be enabled"
    INVALID_SETTINGS: Final = "Module '{name}' is enabled but its settings are invalid: {problems}"
    DUPLICATE_PROVIDER: Final = "More than one enabled module provides the {provider} provider"
    DUPLICATE_IMPORT: Final = "More than one spreadsheet import uses the key '{key}'"


class SpaErrors:
    MISSING_INDEX: Final = "APP_STATIC_DIR is set but {path} does not contain index.html"


class TlsErrors:
    VERIFY_OFF_IN_PRODUCTION: Final = (
        "APP_TLS_VERIFY=false is not allowed in production; "
        "put the corporate CA in certs\\ and set APP_CA_BUNDLE instead"
    )
    BUNDLE_MISSING: Final = "APP_CA_BUNDLE points to {path}, which does not exist"
    BUNDLE_NOT_PEM: Final = (
        "APP_CA_BUNDLE {path} is not a PEM certificate file; export it as "
        "'Base-64 encoded X.509 (.CER)'"
    )


class EmailErrors:
    RECIPIENT_COUNT: Final = "An email needs 1 to {limit} recipients"
    INVALID_ADDRESS: Final = "An email address is not valid"
    SUBJECT_LINE_BREAK: Final = "An email subject cannot contain line breaks"
    SUBJECT_LENGTH: Final = "An email subject must be 1 to {limit} characters"


class DemoText:
    """Output of `python -m app.manage seed-demo`."""

    PRODUCTION: Final = (
        "seed-demo refuses to run when APP_ENVIRONMENT is production: demo accounts share one "
        "known password\n"
    )
    NOT_AT_HEAD: Final = (
        "The database is not at the latest migration (current: {current}, latest: {latest}).\n"
        "Run `uv run alembic upgrade head` in backend/ first.\n"
    )
    NO_REVISION: Final = "none"
    SEED_FAILED: Final = "{kind}: {detail}"
    FAILED: Final = "Demo data '{name}' failed, so nothing was saved: {error}\n"
    CONFLICT: Final = (
        "Another change to the same accounts happened at the same time; run it again\n"
    )
    CREATED: Final = "  created  {username:<16} {role:<11} {state}\n"
    EXISTING: Final = "  kept     {username:<16} (already exists; left unchanged)\n"
    SEEDED: Final = "  {name}: {summary}\n"
    HEADER_ACCOUNTS: Final = "Demo accounts:\n"
    HEADER_DATA: Final = "Sample data:\n"
    NO_SEEDERS: Final = "  (no feature or module registered sample data)\n"
    DONE: Final = (
        "Done. New accounts use the password you entered; nothing was printed or logged.\n"
    )
    STATE_ACTIVE: Final = "active"
    STATE_INACTIVE: Final = "inactive (cannot sign in)"
    STATE_MUST_CHANGE: Final = "must change password at first sign-in"


class LogEvents:
    STARTUP: Final = "app_startup"
    SHUTDOWN: Final = "app_shutdown"
    MODULE_ENABLED: Final = "module_enabled"
    UNHANDLED_ERROR: Final = "unhandled_error"
    DATABASE_UNAVAILABLE: Final = "database_unavailable"
    ORACLE_THICK_MODE: Final = "oracle_thick_mode"
    READINESS_FAILED: Final = "readiness_failed"
    EMAIL_DISCARDED: Final = "email_discarded"
