"""HTTP endpoints for requests. Thin: parse input, call the service, wrap the result."""

from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Path, Query, Request, status
from sqlalchemy.orm import Session

from app.features.requests.constants import RequestMessages, RequestStatus
from app.features.requests.schemas import Decision, NewRequest, RequestOut, RequestPage
from app.features.requests.service import RequestService
from app.platform.audit import AuditRecorder, get_audit_recorder
from app.platform.auth.dependencies import CurrentUser
from app.platform.database import get_session
from app.platform.email import EmailSender, get_email_sender
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(prefix="/requests", tags=["requests (example)"])


def _service(
    request: Request,
    session: Annotated[Session, Depends(get_session)],
    audit: Annotated[AuditRecorder, Depends(get_audit_recorder)],
    email: Annotated[EmailSender, Depends(get_email_sender)],
) -> RequestService:
    settings = request.app.state.settings
    return RequestService(
        session, audit, email, request.app.state.auth.clock, settings.name, settings.public_url
    )


Service = Annotated[RequestService, Depends(_service)]
RequestId = Annotated[int, Path(ge=1)]


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    return {code: {"model": ErrorEnvelope} for code in codes}


@router.get("", responses=_errors(401, 403))
def list_requests(
    user: CurrentUser,
    service: Service,
    # "mine" for the caller's own; "all" for reviewers.
    scope: Literal["mine", "all"] = "mine",
    status_: Annotated[RequestStatus | None, Query(alias="status")] = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 25,
) -> SuccessEnvelope[RequestPage]:
    result = service.page(user, scope == "all", status_, search, page, page_size)
    return success(result, RequestMessages.LISTED)


@router.post("", status_code=status.HTTP_201_CREATED, responses=_errors(401, 403))
def create_request(
    body: NewRequest, user: CurrentUser, service: Service
) -> SuccessEnvelope[RequestOut]:
    return success(service.create(user, body), RequestMessages.CREATED, code=201)


@router.get("/{request_id}", responses=_errors(401, 403, 404))
def get_request(
    request_id: RequestId, user: CurrentUser, service: Service
) -> SuccessEnvelope[RequestOut]:
    return success(service.view(user, *service.get(user, request_id)), RequestMessages.FOUND)


@router.post("/{request_id}/cancel", responses=_errors(401, 403, 404, 409))
def cancel_request(
    request_id: RequestId, user: CurrentUser, service: Service
) -> SuccessEnvelope[RequestOut]:
    return success(service.cancel(user, request_id), RequestMessages.CANCELLED)


@router.post("/{request_id}/approve", responses=_errors(401, 403, 404, 409))
def approve_request(
    request_id: RequestId, body: Decision, user: CurrentUser, service: Service
) -> SuccessEnvelope[RequestOut]:
    return success(service.decide(user, request_id, True, body.note), RequestMessages.APPROVED)


@router.post("/{request_id}/reject", responses=_errors(400, 401, 403, 404, 409))
def reject_request(
    request_id: RequestId, body: Decision, user: CurrentUser, service: Service
) -> SuccessEnvelope[RequestOut]:
    return success(service.decide(user, request_id, False, body.note), RequestMessages.REJECTED)
