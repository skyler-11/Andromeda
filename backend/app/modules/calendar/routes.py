"""Shared calendar: everyone reads; administrators manage it."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.modules.calendar.constants import CalendarMessages
from app.modules.calendar.schemas import (
    CalendarOut,
    EventCreate,
    EventOut,
    EventUpdate,
    ExceptionOut,
    OccurrenceUpdate,
    SeriesPage,
    WeekOut,
    WeekUpdate,
)
from app.modules.calendar.service import CalendarService
from app.platform.audit import AuditRecorder, get_audit_recorder
from app.platform.auth.dependencies import CurrentUser, require_role
from app.platform.auth.models import Role
from app.platform.auth.service import Principal
from app.platform.database import get_session
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/calendar", tags=["calendar"])
Admin = Annotated[Principal, Depends(require_role(Role.ADMIN))]
EventId = Annotated[int, Path(ge=1)]
Version = Annotated[int, Query(ge=1)]


def _service(
    session: Annotated[Session, Depends(get_session)],
    audit: Annotated[AuditRecorder, Depends(get_audit_recorder)],
) -> CalendarService:
    return CalendarService(session, audit)


Service = Annotated[CalendarService, Depends(_service)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


@router.get("", responses=_errors(400, 401, 403))
def calendar(
    start: date, end: date, _: CurrentUser, service: Service
) -> SuccessEnvelope[CalendarOut]:
    return success(service.list_calendar(start, end), CalendarMessages.LISTED)


@router.get("/series", responses=_errors(401, 403))
def list_series(
    _: Admin, service: Service, page: Annotated[int, Query(ge=1, le=10_000)] = 1
) -> SuccessEnvelope[SeriesPage]:
    return success(service.series(page), CalendarMessages.LISTED)


@router.post("/events", status_code=201, responses=_errors(401, 403, 409))
def create(body: EventCreate, actor: Admin, service: Service) -> SuccessEnvelope[EventOut]:
    return success(service.create(body, actor), CalendarMessages.CREATED, code=201)


@router.get("/events/{event_id}", responses=_errors(401, 403, 404))
def get_event(event_id: EventId, _: CurrentUser, service: Service) -> SuccessEnvelope[EventOut]:
    return success(service.get(event_id), CalendarMessages.LISTED)


@router.put("/events/{event_id}", responses=_errors(401, 403, 404, 409))
def update(
    event_id: EventId, body: EventUpdate, actor: Admin, service: Service
) -> SuccessEnvelope[EventOut]:
    return success(service.update(event_id, body, actor), CalendarMessages.UPDATED)


@router.delete("/events/{event_id}", responses=_errors(401, 403, 404, 409))
def delete(
    event_id: EventId, version: Version, actor: Admin, service: Service
) -> SuccessEnvelope[bool]:
    service.delete(event_id, version, actor)
    return success(True, CalendarMessages.DELETED)


@router.get("/events/{event_id}/exceptions", responses=_errors(401, 403, 404))
def exceptions(
    event_id: EventId, _: Admin, service: Service
) -> SuccessEnvelope[list[ExceptionOut]]:
    return success(service.exceptions(event_id), CalendarMessages.EXCEPTIONS_LISTED)


@router.put("/events/{event_id}/occurrences/{original}", responses=_errors(401, 403, 404, 409))
def update_occurrence(
    event_id: EventId,
    original: date,
    body: OccurrenceUpdate,
    actor: Admin,
    service: Service,
) -> SuccessEnvelope[bool]:
    service.change_occurrence(event_id, original, body.version, actor, body)
    return success(True, CalendarMessages.UPDATED)


@router.delete("/events/{event_id}/occurrences/{original}", responses=_errors(401, 403, 404, 409))
def delete_occurrence(
    event_id: EventId,
    original: date,
    version: Version,
    actor: Admin,
    service: Service,
) -> SuccessEnvelope[bool]:
    service.change_occurrence(event_id, original, version, actor, None)
    return success(True, CalendarMessages.DELETED)


@router.delete("/events/{event_id}/exceptions/{original}", responses=_errors(401, 403, 404, 409))
def restore_occurrence(
    event_id: EventId,
    original: date,
    version: Version,
    actor: Admin,
    service: Service,
) -> SuccessEnvelope[bool]:
    service.change_occurrence(event_id, original, version, actor, None, restore=True)
    return success(True, CalendarMessages.UPDATED)


@router.put("/week", responses=_errors(401, 403, 409))
def update_week(body: WeekUpdate, actor: Admin, service: Service) -> SuccessEnvelope[WeekOut]:
    return success(service.update_week(body, actor), CalendarMessages.SETTINGS_UPDATED)
