from datetime import datetime
from typing import Literal

from pydantic import Field

from app.modules.email.models import OutboxEmail
from app.platform.responses import ApiModel


class TestEmailRequest(ApiModel):
    to: str = Field(max_length=320, pattern=r"^[^@\s<>,;\"']+@[^@\s<>,;\"']+\.[^@\s<>,;\"']+$")


class OutboxItem(ApiModel):
    id: int
    created_at: datetime
    recipients: list[str]
    subject: str
    status: Literal["pending", "sent", "failed"]
    attempts: int
    next_attempt_at: datetime
    sent_at: datetime | None
    last_error: str | None

    @classmethod
    def of(cls, email: OutboxEmail) -> "OutboxItem":
        status: Literal["pending", "sent", "failed"] = (
            "sent"
            if email.status == "sent"
            else "failed"
            if email.status == "failed"
            else "pending"
        )
        return cls(
            id=email.id,
            created_at=email.created_at,
            recipients=email.recipients.split(","),
            subject=email.subject,
            status=status,
            attempts=email.attempts,
            next_attempt_at=email.next_attempt_at,
            sent_at=email.sent_at,
            last_error=email.last_error,
        )


class OutboxPage(ApiModel):
    items: list[OutboxItem]
    page: int
    page_size: int
    total: int
    total_pages: int
