"""Email module text, limits and delivery timing. Keep user-facing strings here, not inline."""

from typing import Final

MODULE_NAME: Final = "email"
HEALTH_CHECK_NAME: Final = "Mail server"
# The relay is contacted at most this often by the health check.
HEALTH_CHECK_SECONDS: Final = 300
BATCH_SIZE: Final = 20
DELIVERY_LEASE_MINUTES: Final = 15
ERROR_MAX_LENGTH: Final = 500
# Minutes to wait after the 1st, 2nd, ... failed attempt; the last value repeats.
RETRY_DELAYS_MINUTES: Final = (1, 5, 15, 60, 240)


class OutboxStatus:
    PENDING: Final = "pending"
    SENT: Final = "sent"
    FAILED: Final = "failed"


class EmailMessages:
    TEST_QUEUED: Final = "Test email queued"
    OUTBOX_LISTED: Final = "Outbox"
    RETRY_QUEUED: Final = "Email queued for another attempt"
    TEST_SUBJECT: Final = "{app_name}: test email"
    TEST_HEADING: Final = "Email delivery works"
    TEST_BODY: Final = (
        "This test message was requested by {username} to check the email settings. "
        "No action is needed."
    )


class EmailErrorMessages:
    NOT_FOUND: Final = "The email was not found"
    NOT_FAILED: Final = "Only failed emails can be retried"
    CREDENTIALS_PAIR: Final = "EMAIL_SMTP_USERNAME and EMAIL_SMTP_PASSWORD must be set together"
    PLAINTEXT_LOGIN: Final = (
        "EMAIL_SMTP_SECURITY=none cannot be used with a username and password: the password "
        "would cross the network unencrypted"
    )


class EmailErrorCodes:
    NOT_FOUND: Final = "EMAIL_NOT_FOUND"
    NOT_FAILED: Final = "EMAIL_NOT_FAILED"
    INVALID_MESSAGE: Final = "EMAIL_INVALID_MESSAGE"


class EmailAuditActions:
    TEST: Final = "email.test"
    RETRY: Final = "email.retry"


class EmailCardText:
    FAILED: Final = "Undelivered emails"
    FAILED_HINT: Final = "{pending} waiting to be sent"


class EmailLogEvents:
    SENT: Final = "email_sent"
    ATTEMPT_FAILED: Final = "email_attempt_failed"
    GAVE_UP: Final = "email_gave_up"
    WORKER_FAILED: Final = "email_worker_failed"
    LEASE_LOST: Final = "email_delivery_lease_lost"
