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


class ErrorCodes:
    INTERNAL: Final = "INTERNAL_ERROR"
    VALIDATION: Final = "VALIDATION_FAILED"
    HTTP: Final = "HTTP_ERROR"
    NOT_READY: Final = "NOT_READY"


class ModuleErrors:
    UNKNOWN: Final = "Unknown module(s) in APP_MODULES: {names}. Available: {available}"
    DUPLICATE: Final = "Module '{name}' is listed more than once in APP_MODULES"
    MISSING_PREREQUISITE: Final = "Module '{name}' requires module(s) {missing} to be enabled"
    INVALID_SETTINGS: Final = "Module '{name}' is enabled but its settings are invalid: {problems}"
    DUPLICATE_PROVIDER: Final = "More than one enabled module provides the {provider} provider"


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


class LogEvents:
    STARTUP: Final = "app_startup"
    SHUTDOWN: Final = "app_shutdown"
    MODULE_ENABLED: Final = "module_enabled"
    UNHANDLED_ERROR: Final = "unhandled_error"
    READINESS_FAILED: Final = "readiness_failed"
    EMAIL_DISCARDED: Final = "email_discarded"
