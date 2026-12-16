"""Text, codes and limits for the Requests example feature."""

from enum import StrEnum
from typing import Final

TITLE_MAX: Final = 200
DETAILS_MAX: Final = 4000
NOTE_MAX: Final = 1000
# Named in the audit event when requests keep a deleted account from being removed.
USER_REFERENCE: Final = "requests"
# Names this feature's part of the `seed-demo` report.
DEMO_SEED: Final = "requests"


class RequestStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class RequestCategory(StrEnum):
    EQUIPMENT = "equipment"
    ACCESS = "access"
    TRAINING = "training"
    OTHER = "other"


class RequestMessages:
    LISTED: Final = "Requests"
    FOUND: Final = "Request"
    CREATED: Final = "Request submitted"
    CANCELLED: Final = "Request cancelled"
    APPROVED: Final = "Request approved"
    REJECTED: Final = "Request rejected"


class RequestErrorMessages:
    NOT_FOUND: Final = "The request was not found"
    NOT_PENDING: Final = "Only pending requests can be changed; this one has already been decided"
    OWN_REQUEST: Final = "You cannot decide on your own request; ask another administrator"
    NOTE_REQUIRED: Final = "Give a reason when rejecting a request"


class RequestErrorCodes:
    NOT_FOUND: Final = "REQUEST_NOT_FOUND"
    NOT_PENDING: Final = "REQUEST_NOT_PENDING"
    OWN_REQUEST: Final = "REQUEST_OWN_DECISION"
    NOTE_REQUIRED: Final = "REQUEST_NOTE_REQUIRED"


class RequestAuditActions:
    """Stable audit action names; never rename."""

    CREATED: Final = "requests.create"
    CANCELLED: Final = "requests.cancel"
    APPROVED: Final = "requests.approve"
    REJECTED: Final = "requests.reject"


AUDIT_TARGET: Final = "request"


class RequestEmailText:
    SUBJECT: Final = "{app}: your request was {decision}"
    HEADING: Final = "Your request was {decision}"
    BODY: Final = 'Hello {name}, {decider} {decision} your request "{title}".'
    NOTE: Final = "Note: {note}"
    ACTION: Final = "Open the request"


class RequestCardText:
    PENDING_REVIEW: Final = "Requests to review"
    PENDING_REVIEW_HINT: Final = "Pending requests waiting for a decision"
    MY_OPEN: Final = "My open requests"
    MY_OPEN_HINT: Final = "Your requests that are still pending"


class RequestLogEvents:
    CREATED: Final = "request_created"
    DECIDED: Final = "request_decided"
    CANCELLED: Final = "request_cancelled"


class RequestDemoText:
    SUMMARY: Final = "added {added} sample requests ({kept} already present or skipped)"
    SKIPPED: Final = "skipped: needs an active user and an active administrator"


# Key of the Excel import; also its address, /imports/requests.
IMPORT_KEY: Final = "requests"


class RequestImportText:
    TITLE: Final = "Requests"
    TITLE_HEADER: Final = "Title"
    DETAILS_HEADER: Final = "Details"
    CATEGORY_HEADER: Final = "Category"
    TITLE_HINT: Final = f"Up to {TITLE_MAX} characters"
    DETAILS_HINT: Final = f"Optional, up to {DETAILS_MAX} characters"
    CATEGORY_HINT: Final = "equipment, access, training or other; other when empty"
