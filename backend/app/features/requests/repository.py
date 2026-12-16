"""Queries for requests. Status changes are conditional updates, so two decisions cannot race."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, cast

from sqlalchemy import CursorResult, func, or_, select, update
from sqlalchemy.orm import Session

from app.features.requests.constants import RequestStatus
from app.features.requests.models import Request
from app.platform.auth.models import User


@dataclass(frozen=True)
class RequestFilters:
    # None lists every requester's requests (administrators only).
    requester_id: int | None
    status: RequestStatus | None = None
    search: str | None = None


class RequestRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def commit(self) -> None:
        self.session.commit()

    def add(self, request: Request) -> None:
        self.session.add(request)
        self.session.flush()

    def add_all(self, requests: Sequence[Request]) -> None:
        self.session.add_all(requests)
        self.session.flush()

    def get(self, request_id: int) -> tuple[Request, User] | None:
        row = self.session.execute(
            select(Request, User)
            .join(User, User.id == Request.requester_id)
            .where(Request.id == request_id)
        ).one_or_none()
        return None if row is None else (row[0], row[1])

    def page(
        self, filters: RequestFilters, offset: int, limit: int
    ) -> tuple[list[tuple[Request, User]], int]:
        conditions = []
        if filters.requester_id is not None:
            conditions.append(Request.requester_id == filters.requester_id)
        if filters.status is not None:
            conditions.append(Request.status == filters.status.value)
        if filters.search:
            term = filters.search.lower()
            conditions.append(
                or_(
                    func.lower(Request.title).contains(term, autoescape=True),
                    func.lower(User.display_name).contains(term, autoescape=True),
                    func.lower(User.username).contains(term, autoescape=True),
                )
            )
        base = select(Request, User).join(User, User.id == Request.requester_id).where(*conditions)
        total = self.session.scalar(select(func.count()).select_from(base.subquery())) or 0
        rows = self.session.execute(
            base.order_by(Request.created_at.desc(), Request.id.desc()).offset(offset).limit(limit)
        ).all()
        return [(row[0], row[1]) for row in rows], total

    def count(
        self,
        status: RequestStatus,
        requester_id: int | None = None,
        exclude_requester_id: int | None = None,
    ) -> int:
        query = select(func.count(Request.id)).where(Request.status == status.value)
        if requester_id is not None:
            query = query.where(Request.requester_id == requester_id)
        if exclude_requester_id is not None:
            query = query.where(Request.requester_id != exclude_requester_id)
        return self.session.scalar(query) or 0

    def change_status(self, request_id: int, new_status: RequestStatus, **values: Any) -> bool:
        """Move a pending request to `new_status`; False if it was no longer pending."""
        result = self.session.execute(
            update(Request)
            .where(Request.id == request_id, Request.status == RequestStatus.PENDING.value)
            .values(status=new_status.value, **values)
            .execution_options(synchronize_session="fetch")
        )
        return cast(CursorResult[Any], result).rowcount == 1

    def refreshed(self, request: Request) -> Request:
        self.session.refresh(request)
        return request


def refers_to_user(session: Session, user_id: int) -> bool:
    """Whether any request was made or decided by the account; keeps it from a hard delete."""
    found = session.scalar(
        select(Request.id)
        .where(or_(Request.requester_id == user_id, Request.decided_by_id == user_id))
        .limit(1)
    )
    return found is not None
