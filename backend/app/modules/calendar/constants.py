"""Calendar limits and user-facing messages."""

MAX_EVENT_DAYS = 366
MAX_QUERY_DAYS = 62
MAX_RESULTS = 2000


class CalendarMessages:
    LISTED = "Calendar loaded."
    CREATED = "Event created."
    UPDATED = "Event updated."
    DELETED = "Event deleted."
    SETTINGS_UPDATED = "Working days updated."
    EXCEPTIONS_LISTED = "Event exceptions loaded."


class CalendarErrors:
    NOT_FOUND = "Calendar event not found."
    CONFLICT = "The event changed. Refresh and try again."
    EXCEPTIONS_EXIST = "Resolve the event's exceptions before changing its dates or recurrence."
    INVALID_OCCURRENCE = "The requested occurrence does not exist."
    TOO_MANY = "Too many calendar entries in this range. Contact an administrator."
    INVALID_RANGE = "The calendar range is invalid or too large."
