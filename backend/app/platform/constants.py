"""Text for platform responses, errors and logs. Keep user-facing strings here, not inline."""

from typing import Final

REQUEST_ID_HEADER: Final = "X-Request-ID"


class Messages:
    OK: Final = "OK"
    LIVE: Final = "Service is running"
    READY: Final = "Service is ready"
    NOT_READY: Final = "Service is not ready"
    META: Final = "Application metadata"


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


class LogEvents:
    STARTUP: Final = "app_startup"
    SHUTDOWN: Final = "app_shutdown"
    MODULE_ENABLED: Final = "module_enabled"
    UNHANDLED_ERROR: Final = "unhandled_error"
    READINESS_FAILED: Final = "readiness_failed"
