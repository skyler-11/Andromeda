"""Administrator email tools: test send, outbox review and retry of failed messages."""

from math import ceil
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Path, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.email.constants import (
    EmailAuditActions,
    EmailErrorCodes,
    EmailErrorMessages,
    EmailMessages,
    OutboxStatus,
)
from app.modules.email.models import OutboxEmail
from app.modules.email.schemas import OutboxItem, OutboxPage, TestEmailRequest
from app.platform.audit import AuditEvent, AuditRecorder, get_audit_recorder
from app.platform.auth.dependencies import require_role
from app.platform.auth.models import Role
from app.platform.auth.service import Principal
from app.platform.database import get_session
from app.platform.email import EmailMessage, EmailSender, compose, get_email_sender
from app.platform.errors import AppError
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/email", tags=["email"])

Admin = Annotated[Principal, Depends(require_role(Role.ADMIN))]
DbSession = Annotated[Session, Depends(get_session)]
Sender = Annotated[EmailSender, Depends(get_email_sender)]
Audit = Annotated[AuditRecorder, Depends(get_audit_recorder)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


def _audit(actor: Principal, action: str, **details: str) -> AuditEvent:
    return AuditEvent(
        action=action, actor_id=actor.user_id, actor_username=actor.username, details=details
    )


@router.post("/test", status_code=status.HTTP_202_ACCEPTED, responses=_errors(400, 401, 403))
def send_test_email(
    body: TestEmailRequest,
    request: Request,
    actor: Admin,
    session: DbSession,
    sender: Sender,
    audit: Audit,
) -> SuccessEnvelope[None]:
    app_name: str = request.app.state.settings.name
    text, html = compose(
        app_name,
        EmailMessages.TEST_HEADING,
        [EmailMessages.TEST_BODY.format(username=actor.username)],
    )
    try:
        message = EmailMessage(
            to=(body.to,),
            subject=EmailMessages.TEST_SUBJECT.format(app_name=app_name),
            text=text,
            html=html,
        )
    except ValueError as exc:
        raise AppError(400, str(exc), EmailErrorCodes.INVALID_MESSAGE) from None
    sender.queue(session, message)
    audit.record(session, _audit(actor, EmailAuditActions.TEST, to=body.to))
    session.commit()
    return success(None, EmailMessages.TEST_QUEUED, code=202)


@router.get("/outbox", responses=_errors(401, 403))
def list_outbox(
    _: Admin,
    session: DbSession,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
    status_filter: Annotated[
        Literal["pending", "sent", "failed"] | None, Query(alias="status")
    ] = None,
) -> SuccessEnvelope[OutboxPage]:
    clauses = [OutboxEmail.status == status_filter] if status_filter else []
    total = session.scalar(select(func.count(OutboxEmail.id)).where(*clauses)) or 0
    rows = session.scalars(
        select(OutboxEmail)
        .where(*clauses)
        .order_by(OutboxEmail.created_at.desc(), OutboxEmail.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    result = OutboxPage(
        items=[OutboxItem.of(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=ceil(total / page_size),
    )
    return success(result, EmailMessages.OUTBOX_LISTED)


@router.post("/outbox/{email_id}/retry", responses=_errors(401, 403, 404, 409))
def retry_email(
    email_id: Annotated[int, Path(ge=1)],
    request: Request,
    actor: Admin,
    session: DbSession,
    audit: Audit,
) -> SuccessEnvelope[OutboxItem]:
    email = session.get(OutboxEmail, email_id, with_for_update=True)
    if email is None:
        raise AppError(404, EmailErrorMessages.NOT_FOUND, EmailErrorCodes.NOT_FOUND)
    if email.status != OutboxStatus.FAILED:
        raise AppError(409, EmailErrorMessages.NOT_FAILED, EmailErrorCodes.NOT_FAILED)
    email.status = OutboxStatus.PENDING
    email.attempts = 0
    email.next_attempt_at = request.app.state.auth.clock()
    audit.record(session, _audit(actor, EmailAuditActions.RETRY, email_id=str(email.id)))
    session.commit()
    return success(OutboxItem.of(email), EmailMessages.RETRY_QUEUED)
