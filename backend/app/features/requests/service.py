"""Business rules for requests: anyone signed in submits and cancels their own; administrators
decide on others' requests, never their own (separation of duties)."""

from collections.abc import Callable
from datetime import datetime
from math import ceil

from sqlalchemy.orm import Session

from app.features.requests.constants import (
    AUDIT_TARGET,
    RequestAuditActions,
    RequestEmailText,
    RequestErrorCodes,
    RequestErrorMessages,
    RequestLogEvents,
    RequestStatus,
)
from app.features.requests.models import Request
from app.features.requests.repository import RequestFilters, RequestRepository
from app.features.requests.schemas import NewRequest, RequestOut, RequestPage
from app.platform.audit import AuditEvent, AuditRecorder, AuditValue
from app.platform.auth.constants import AuthErrorCodes, AuthErrorMessages
from app.platform.auth.models import ROLE_RANK, Role, User
from app.platform.auth.service import Principal
from app.platform.email import EmailMessage, EmailSender, compose
from app.platform.errors import AppError
from app.platform.logging import get_logger

# Who may review everyone's requests. Change this one line to give the role to someone else.
REVIEWER_ROLE = Role.ADMIN


def is_reviewer(user: Principal) -> bool:
    return ROLE_RANK[user.role] >= ROLE_RANK[REVIEWER_ROLE]


def _not_found() -> AppError:
    return AppError(404, RequestErrorMessages.NOT_FOUND, RequestErrorCodes.NOT_FOUND)


def new_request(body: NewRequest, requester_id: int, now: datetime) -> Request:
    return Request(
        title=body.title,
        details=body.details,
        category=body.category.value,
        status=RequestStatus.PENDING.value,
        requester_id=requester_id,
        created_at=now,
        updated_at=now,
    )


class RequestService:
    def __init__(
        self,
        session: Session,
        audit: AuditRecorder,
        email: EmailSender,
        clock: Callable[[], datetime],
        app_name: str,
        public_url: str | None,
    ) -> None:
        self.repo = RequestRepository(session)
        self.session = session
        self.audit = audit
        self.email = email
        self.clock = clock
        self.app_name = app_name
        self.public_url = public_url
        self.log = get_logger()

    def page(
        self,
        actor: Principal,
        everyone: bool,
        status: RequestStatus | None,
        search: str | None,
        page: int,
        page_size: int,
    ) -> RequestPage:
        if everyone and not is_reviewer(actor):
            raise AppError(403, AuthErrorMessages.FORBIDDEN, AuthErrorCodes.FORBIDDEN)
        filters = RequestFilters(
            requester_id=None if everyone else actor.user_id,
            status=status,
            search=search.strip() if search and search.strip() else None,
        )
        rows, total = self.repo.page(filters, (page - 1) * page_size, page_size)
        return RequestPage(
            items=[self.view(actor, request, requester) for request, requester in rows],
            page=page,
            page_size=page_size,
            total=total,
            total_pages=ceil(total / page_size),
        )

    def get(self, actor: Principal, request_id: int) -> tuple[Request, User]:
        """Own requests, or any request for a reviewer; others read as not found."""
        found = self.repo.get(request_id)
        if found is None or (found[0].requester_id != actor.user_id and not is_reviewer(actor)):
            raise _not_found()
        return found

    def view(self, actor: Principal, request: Request, requester: User) -> RequestOut:
        pending = request.status == RequestStatus.PENDING.value
        own = request.requester_id == actor.user_id
        return RequestOut.of(
            request,
            requester,
            can_cancel=pending and own,
            can_decide=pending and not own and is_reviewer(actor),
        )

    def create(self, actor: Principal, body: NewRequest) -> RequestOut:
        request = new_request(body, actor.user_id, self.clock())
        self.repo.add(request)
        self._audit(RequestAuditActions.CREATED, actor, request, category=request.category)
        self.repo.commit()
        self.log.info(RequestLogEvents.CREATED, request_id=request.id, user_id=actor.user_id)
        return self.view(actor, *self.get(actor, request.id))

    def cancel(self, actor: Principal, request_id: int) -> RequestOut:
        request, _ = self.get(actor, request_id)
        if request.requester_id != actor.user_id:
            raise _not_found()
        self._change(request.id, RequestStatus.CANCELLED, updated_at=self.clock())
        self._audit(RequestAuditActions.CANCELLED, actor, request)
        self.repo.commit()
        self.log.info(RequestLogEvents.CANCELLED, request_id=request.id)
        return self.view(actor, *self.get(actor, request.id))

    def decide(
        self, actor: Principal, request_id: int, approve: bool, note: str | None
    ) -> RequestOut:
        if not is_reviewer(actor):
            raise AppError(403, AuthErrorMessages.FORBIDDEN, AuthErrorCodes.FORBIDDEN)
        request, requester = self.get(actor, request_id)
        if request.requester_id == actor.user_id:
            raise AppError(403, RequestErrorMessages.OWN_REQUEST, RequestErrorCodes.OWN_REQUEST)
        if not approve and not note:
            raise AppError(400, RequestErrorMessages.NOTE_REQUIRED, RequestErrorCodes.NOTE_REQUIRED)
        now = self.clock()
        status = RequestStatus.APPROVED if approve else RequestStatus.REJECTED
        self._change(
            request.id,
            status,
            decided_by_id=actor.user_id,
            decided_by_name=actor.display_name,
            decision_note=note,
            decided_at=now,
            updated_at=now,
        )
        action = RequestAuditActions.APPROVED if approve else RequestAuditActions.REJECTED
        self._audit(action, actor, request)
        self._notify(requester, request, actor, status, note)
        self.repo.commit()
        self.log.info(RequestLogEvents.DECIDED, request_id=request.id, status=status.value)
        return self.view(actor, *self.get(actor, request.id))

    def _change(self, request_id: int, status: RequestStatus, **values: object) -> None:
        if not self.repo.change_status(request_id, status, **values):
            raise AppError(409, RequestErrorMessages.NOT_PENDING, RequestErrorCodes.NOT_PENDING)

    def _audit(
        self, action: str, actor: Principal, request: Request, **details: AuditValue
    ) -> None:
        event = AuditEvent(
            action=action,
            actor_id=actor.user_id,
            actor_username=actor.username,
            target_type=AUDIT_TARGET,
            target_id=str(request.id),
            details={"title": request.title, **details},
        )
        self.audit.record(self.session, event)

    def _notify(
        self,
        requester: User,
        request: Request,
        actor: Principal,
        status: RequestStatus,
        note: str | None,
    ) -> None:
        """Queued in this transaction, so the email goes only if the decision commits."""
        if not requester.email:
            return
        decision = status.value
        paragraphs = [
            RequestEmailText.BODY.format(
                name=requester.display_name,
                decider=actor.display_name,
                decision=decision,
                title=request.title,
            )
        ]
        if note:
            paragraphs.append(RequestEmailText.NOTE.format(note=note))
        action = None
        if self.public_url:
            action = (RequestEmailText.ACTION, f"{self.public_url}/requests/{request.id}")
        text, html = compose(
            self.app_name, RequestEmailText.HEADING.format(decision=decision), paragraphs, action
        )
        subject = RequestEmailText.SUBJECT.format(app=self.app_name, decision=decision)
        self.email.queue(self.session, EmailMessage((requester.email,), subject, text, html))
