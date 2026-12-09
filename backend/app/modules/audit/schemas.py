import json
from datetime import datetime
from typing import Literal

from pydantic import AwareDatetime, Field

from app.modules.audit.models import AuditEntry
from app.platform.audit import AuditValue
from app.platform.responses import ApiModel


class AuditEventOut(ApiModel):
    id: int
    occurred_at: datetime
    action: str
    outcome: Literal["success", "failure"]
    actor_id: int | None
    actor_username: str | None
    target_type: str | None
    target_id: str | None
    request_id: str | None
    client_ip: str | None
    details: dict[str, AuditValue] | None

    @classmethod
    def of(cls, entry: AuditEntry) -> "AuditEventOut":
        details: dict[str, AuditValue] | None = None
        if entry.details:
            try:
                details = json.loads(entry.details)
            except ValueError:
                # A clipped record is not valid JSON; show it rather than hide the evidence.
                details = {"raw": entry.details}
        return cls(
            id=entry.id,
            occurred_at=entry.occurred_at,
            action=entry.action,
            outcome="failure" if entry.outcome == "failure" else "success",
            actor_id=entry.actor_id,
            actor_username=entry.actor_username,
            target_type=entry.target_type,
            target_id=entry.target_id,
            request_id=entry.request_id,
            client_ip=entry.client_ip,
            details=details,
        )


class AuditEventPage(ApiModel):
    items: list[AuditEventOut]
    page: int
    page_size: int
    total: int
    total_pages: int


class AuditPurgeRequest(ApiModel):
    # Events that occurred before this time are deleted.
    before: AwareDatetime
    confirm: str = Field(max_length=20)


class AuditPurgeResult(ApiModel):
    deleted: int
