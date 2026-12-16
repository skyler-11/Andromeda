"""Expand yearly date-only events without changing their original occurrence identities."""

from datetime import date

from app.modules.calendar.models import CalendarEvent


def occurrence(event: CalendarEvent, year: int) -> tuple[date, date] | None:
    original_start = date.fromisoformat(event.start_date)
    original_end = date.fromisoformat(event.end_date)
    if year < original_start.year or (not event.annual and year != original_start.year):
        return None
    try:
        start = original_start.replace(year=year)
        end = original_end.replace(year=year + original_end.year - original_start.year)
    except ValueError:
        return None
    return start, end
