"""Request and response shapes for the Requests example feature."""

from datetime import datetime

from pydantic import Field, field_validator

from app.features.requests.constants import (
    DETAILS_MAX,
    NOTE_MAX,
    TITLE_MAX,
    RequestCategory,
    RequestStatus,
)
from app.features.requests.models import Request
from app.platform.auth.models import User
from app.platform.responses import ApiModel


def _trimmed(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


class NewRequest(ApiModel):
    title: str = Field(min_length=1, max_length=TITLE_MAX)
    details: str = Field(default="", max_length=DETAILS_MAX)
    category: RequestCategory = RequestCategory.OTHER

    @field_validator("title", "details", mode="before")
    @classmethod
    def trim(cls, value: object) -> object:
        return _trimmed(value)


class Decision(ApiModel):
    # Optional when approving, required when rejecting (checked by the service).
    note: str | None = Field(default=None, max_length=NOTE_MAX)

    @field_validator("note", mode="before")
    @classmethod
    def trim(cls, value: object) -> object:
        trimmed = _trimmed(value)
        return trimmed or None


class Person(ApiModel):
    id: int
    username: str
    display_name: str


class RequestOut(ApiModel):
    id: int
    title: str
    details: str
    category: RequestCategory
    status: RequestStatus
    requester: Person
    decided_by: str | None
    decision_note: str | None
    created_at: datetime
    updated_at: datetime
    decided_at: datetime | None
    # What the caller may do now, so the UI shows only valid actions.
    can_cancel: bool
    can_decide: bool

    @classmethod
    def of(
        cls, request: Request, requester: User, can_cancel: bool, can_decide: bool
    ) -> "RequestOut":
        return cls(
            id=request.id,
            title=request.title,
            details=request.details,
            category=RequestCategory(request.category),
            status=RequestStatus(request.status),
            requester=Person(
                id=requester.id, username=requester.username, display_name=requester.display_name
            ),
            decided_by=request.decided_by_name,
            decision_note=request.decision_note,
            created_at=request.created_at,
            updated_at=request.updated_at,
            decided_at=request.decided_at,
            can_cancel=can_cancel,
            can_decide=can_decide,
        )


class RequestPage(ApiModel):
    items: list[RequestOut]
    page: int
    page_size: int
    total: int
    total_pages: int
