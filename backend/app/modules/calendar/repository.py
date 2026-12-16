"""Database access for shared calendar data."""

from datetime import date

from sqlalchemy import and_, false, func, or_, select, true
from sqlalchemy.orm import Session

from app.modules.calendar.constants import MAX_RESULTS
from app.modules.calendar.models import CalendarEvent, CalendarException, CalendarWeek


class CalendarRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def events(self, start: date, end: date) -> list[CalendarEvent]:
        moved = (
            select(CalendarException.id)
            .where(
                CalendarException.event_id == CalendarEvent.id,
                CalendarException.cancelled == false(),
                CalendarException.start_date <= end.isoformat(),
                CalendarException.end_date >= start.isoformat(),
            )
            .exists()
        )
        query = select(CalendarEvent).where(
            or_(
                and_(
                    CalendarEvent.start_date <= end.isoformat(),
                    or_(
                        CalendarEvent.annual == true(), CalendarEvent.end_date >= start.isoformat()
                    ),
                ),
                moved,
            )
        )
        return list(self.session.scalars(query.limit(MAX_RESULTS + 1)))

    def event(self, event_id: int) -> CalendarEvent | None:
        return self.session.get(CalendarEvent, event_id)

    def series(self, page: int, page_size: int) -> tuple[list[CalendarEvent], int]:
        query = select(CalendarEvent).where(CalendarEvent.annual == true())
        total = self.session.scalar(
            select(func.count()).select_from(CalendarEvent).where(CalendarEvent.annual == true())
        )
        rows = self.session.scalars(
            query.order_by(CalendarEvent.id.desc()).offset((page - 1) * page_size).limit(page_size)
        )
        return list(rows), total or 0

    def exceptions(self, event_id: int | None = None) -> list[CalendarException]:
        query = select(CalendarException)
        if event_id is not None:
            query = query.where(CalendarException.event_id == event_id)
        return list(self.session.scalars(query.limit(MAX_RESULTS + 1)))

    def visible_exceptions(self, start: date, end: date) -> list[CalendarException]:
        lower = f"{max(1, start.year - 1):04d}-01-01"
        upper = f"{end.year:04d}-12-31"
        query = select(CalendarException).where(
            or_(
                CalendarException.occurrence_date.between(lower, upper),
                and_(
                    CalendarException.start_date <= end.isoformat(),
                    CalendarException.end_date >= start.isoformat(),
                ),
            ),
        )
        return list(self.session.scalars(query.limit(MAX_RESULTS + 1)))

    def exception(self, event_id: int, occurrence_date: str) -> CalendarException | None:
        return self.session.scalar(
            select(CalendarException).where(
                CalendarException.event_id == event_id,
                CalendarException.occurrence_date == occurrence_date,
            )
        )

    def week(self) -> CalendarWeek | None:
        return self.session.get(CalendarWeek, 1)
