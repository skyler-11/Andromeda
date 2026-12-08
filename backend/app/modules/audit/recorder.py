import json
from collections.abc import Callable
from datetime import datetime

from sqlalchemy.orm import Session

from app.modules.audit.constants import DETAILS_MAX_LENGTH
from app.modules.audit.models import AuditEntry
from app.platform.audit import AuditEvent
from app.platform.database import utcnow
from app.platform.request_context import current_request


def _clip(value: str | None, length: int) -> str | None:
    return value[:length] if value is not None else None


def _details(event: AuditEvent) -> str | None:
    if not event.details:
        return None
    text = json.dumps(dict(event.details), ensure_ascii=False, sort_keys=True)
    # Clipped JSON is still readable for investigation; dropping the field would lose evidence.
    return text[:DETAILS_MAX_LENGTH]


class DatabaseAuditRecorder:
    """Stores events in `audit_events` within the caller's transaction."""

    def __init__(self, clock: Callable[[], datetime] = utcnow) -> None:
        self.clock = clock

    def record(self, session: Session, event: AuditEvent) -> None:
        request = current_request()
        session.add(
            AuditEntry(
                occurred_at=self.clock(),
                action=event.action[:100],
                outcome=event.outcome,
                actor_id=event.actor_id,
                actor_username=_clip(event.actor_username, 150),
                target_type=_clip(event.target_type, 50),
                target_id=_clip(event.target_id, 100),
                request_id=request.request_id,
                client_ip=request.client_ip,
                details=_details(event),
            )
        )
