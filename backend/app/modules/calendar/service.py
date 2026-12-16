"""Calendar operations and transactional audit."""

from collections import defaultdict
from datetime import date
from math import ceil

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from app.modules.calendar.constants import MAX_QUERY_DAYS, MAX_RESULTS, CalendarErrors
from app.modules.calendar.models import CalendarEvent, CalendarException, CalendarWeek
from app.modules.calendar.recurrence import occurrence
from app.modules.calendar.repository import CalendarRepository
from app.modules.calendar.schemas import (
    CalendarOut,
    EventCreate,
    EventOut,
    EventUpdate,
    ExceptionOut,
    OccurrenceOut,
    OccurrenceUpdate,
    SeriesPage,
    WeekOut,
    WeekUpdate,
)
from app.platform.audit import AuditEvent, AuditRecorder
from app.platform.auth.service import Principal
from app.platform.errors import AppError


def _error(code: int, message: str, name: str) -> AppError:
    return AppError(code, message, f"CALENDAR_{name}")


def _event_out(event: CalendarEvent) -> EventOut:
    return EventOut(
        id=event.id,
        version=event.version,
        title=event.title,
        description=event.description,
        start_date=date.fromisoformat(event.start_date),
        end_date=date.fromisoformat(event.end_date),
        annual=event.annual,
        non_working=event.non_working,
    )


def _week_out(week: CalendarWeek | None) -> WeekOut:
    bits = week.working_days if week else "1111100"
    return WeekOut(
        working_days=[i for i, bit in enumerate(bits) if bit == "1"],
        version=week.version if week else 1,
    )


class CalendarService:
    def __init__(self, session: Session, audit: AuditRecorder) -> None:
        self.session = session
        self.repo = CalendarRepository(session)
        self.audit = audit

    def _get(self, event_id: int, version: int | None = None) -> CalendarEvent:
        event = self.repo.event(event_id)
        if event is None:
            raise _error(404, CalendarErrors.NOT_FOUND, "NOT_FOUND")
        if version is not None and version != event.version:
            raise _error(409, CalendarErrors.CONFLICT, "CONFLICT")
        return event

    def _commit(self, actor: Principal, action: str, target: str) -> None:
        self.audit.record(
            self.session,
            AuditEvent(
                action=f"calendar.{action}",
                actor_id=actor.user_id,
                actor_username=actor.username,
                target_type="calendar",
                target_id=target,
            ),
        )
        try:
            self.session.commit()
        except (StaleDataError, IntegrityError) as exc:
            self.session.rollback()
            raise _error(409, CalendarErrors.CONFLICT, "CONFLICT") from exc

    def list_calendar(self, start: date, end: date) -> CalendarOut:
        if not 0 <= (end - start).days < MAX_QUERY_DAYS:
            raise _error(400, CalendarErrors.INVALID_RANGE, "INVALID_RANGE")
        events = self.repo.events(start, end)
        exceptions = self.repo.visible_exceptions(start, end)
        if len(events) > MAX_RESULTS or len(exceptions) > MAX_RESULTS:
            raise _error(400, CalendarErrors.TOO_MANY, "TOO_MANY")
        overrides = {(row.event_id, row.occurrence_date): row for row in exceptions}
        override_years: dict[int, set[int]] = defaultdict(set)
        for row in exceptions:
            override_years[row.event_id].add(int(row.occurrence_date[:4]))
        items: list[OccurrenceOut] = []
        for event in events:
            years = set(range(max(1, start.year - 1), end.year + 1))
            years.update(override_years[event.id])
            for year in years:
                dates = occurrence(event, year)
                if dates is None:
                    continue
                initial, final = dates
                override = overrides.get((event.id, initial.isoformat()))
                if override and override.cancelled:
                    continue
                actual_start = (
                    date.fromisoformat(override.start_date)
                    if override and override.start_date
                    else initial
                )
                actual_end = (
                    date.fromisoformat(override.end_date)
                    if override and override.end_date
                    else final
                )
                if actual_start <= end and actual_end >= start:
                    items.append(
                        OccurrenceOut(
                            id=event.id,
                            occurrence_date=initial,
                            annual=event.annual,
                            title=override.title
                            if override and override.title is not None
                            else event.title,
                            description=override.description if override else event.description,
                            start_date=actual_start,
                            end_date=actual_end,
                            non_working=override.non_working
                            if override and override.non_working is not None
                            else event.non_working,
                            exception=override is not None,
                            version=event.version,
                        )
                    )
                    if len(items) > MAX_RESULTS:
                        raise _error(400, CalendarErrors.TOO_MANY, "TOO_MANY")
        items.sort(key=lambda item: (item.start_date, item.title, item.id))
        return CalendarOut(items=items, week=_week_out(self.repo.week()))

    def create(self, body: EventCreate, actor: Principal) -> EventOut:
        event = CalendarEvent(
            title=body.title,
            description=body.description or None,
            start_date=body.start_date.isoformat(),
            end_date=body.end_date.isoformat(),
            annual=body.annual,
            non_working=body.non_working,
        )
        self.session.add(event)
        self.session.flush()
        self._commit(actor, "created", str(event.id))
        return _event_out(event)

    def get(self, event_id: int) -> EventOut:
        return _event_out(self._get(event_id))

    def series(self, page: int) -> SeriesPage:
        rows, total = self.repo.series(page, 25)
        return SeriesPage(
            items=[_event_out(row) for row in rows], page=page, total_pages=ceil(total / 25)
        )

    def update(self, event_id: int, body: EventUpdate, actor: Principal) -> EventOut:
        event = self._get(event_id, body.version)
        dates_changed = (event.start_date, event.end_date, event.annual) != (
            body.start_date.isoformat(),
            body.end_date.isoformat(),
            body.annual,
        )
        if dates_changed and self.repo.exceptions(event_id):
            raise _error(409, CalendarErrors.EXCEPTIONS_EXIST, "EXCEPTIONS_EXIST")
        event.title, event.description = body.title, body.description or None
        event.start_date, event.end_date = body.start_date.isoformat(), body.end_date.isoformat()
        event.annual, event.non_working = body.annual, body.non_working
        event.version += 1
        self._commit(actor, "updated", str(event.id))
        return _event_out(event)

    def delete(self, event_id: int, version: int, actor: Principal) -> None:
        event = self._get(event_id, version)
        self.session.delete(event)
        self._commit(actor, "deleted", str(event_id))

    def exceptions(self, event_id: int) -> list[ExceptionOut]:
        self._get(event_id)
        rows = self.repo.exceptions(event_id)
        if len(rows) > MAX_RESULTS:
            raise _error(400, CalendarErrors.TOO_MANY, "TOO_MANY")
        return [
            ExceptionOut(
                occurrence_date=date.fromisoformat(row.occurrence_date),
                cancelled=row.cancelled,
                start_date=date.fromisoformat(row.start_date) if row.start_date else None,
                end_date=date.fromisoformat(row.end_date) if row.end_date else None,
            )
            for row in rows
        ]

    def change_occurrence(
        self,
        event_id: int,
        original: date,
        version: int,
        actor: Principal,
        body: OccurrenceUpdate | None,
        *,
        restore: bool = False,
    ) -> None:
        event = self._get(event_id, version)
        dates = occurrence(event, original.year)
        if not event.annual or dates is None or dates[0] != original:
            raise _error(404, CalendarErrors.INVALID_OCCURRENCE, "INVALID_OCCURRENCE")
        row = self.repo.exception(event_id, original.isoformat())
        if restore:
            if row is None:
                raise _error(404, CalendarErrors.INVALID_OCCURRENCE, "INVALID_OCCURRENCE")
            self.session.delete(row)
        else:
            if row is None:
                row = CalendarException(
                    event_id=event_id, occurrence_date=original.isoformat(), cancelled=False
                )
                self.session.add(row)
            row.cancelled = body is None
            row.title = body.title if body else None
            row.description = body.description or None if body else None
            row.start_date = body.start_date.isoformat() if body else None
            row.end_date = body.end_date.isoformat() if body else None
            row.non_working = body.non_working if body else None
        event.version += 1
        self._commit(actor, "occurrence_changed", str(event_id))

    def update_week(self, body: WeekUpdate, actor: Principal) -> WeekOut:
        week = self.repo.week()
        if week is None:
            if body.version != 1:
                raise _error(409, CalendarErrors.CONFLICT, "CONFLICT")
            week = CalendarWeek(id=1, working_days="1111100", version=1)
            self.session.add(week)
            try:
                self.session.flush()
            except IntegrityError as exc:
                self.session.rollback()
                raise _error(409, CalendarErrors.CONFLICT, "CONFLICT") from exc
        elif week.version != body.version:
            raise _error(409, CalendarErrors.CONFLICT, "CONFLICT")
        week.working_days = "".join("1" if day in body.working_days else "0" for day in range(7))
        week.version += 1
        self._commit(actor, "week_updated", "week")
        return _week_out(week)
