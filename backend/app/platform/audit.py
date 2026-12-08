"""Audit trail interface: the platform describes events, an optional module stores them.

Recorders add the event to the caller's database session, so the audit entry commits or rolls
back together with the change it describes. Never put passwords, tokens or other secrets in an
event.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Literal, Protocol

from fastapi import Request
from sqlalchemy.orm import Session

AuditValue = str | int | bool | None
AuditOutcome = Literal["success", "failure"]


@dataclass(frozen=True)
class AuditEvent:
    action: str
    actor_id: int | None = None
    actor_username: str | None = None
    target_type: str | None = None
    target_id: str | None = None
    outcome: AuditOutcome = "success"
    details: Mapping[str, AuditValue] = field(default_factory=dict)


class AuditRecorder(Protocol):
    def record(self, session: Session, event: AuditEvent) -> None:
        """Add the event to `session`; the caller commits it with the audited change."""


class NullAuditRecorder:
    """Used when no audit module is enabled: events are discarded."""

    def record(self, session: Session, event: AuditEvent) -> None:
        return None


def get_audit_recorder(request: Request) -> AuditRecorder:
    recorder: AuditRecorder = request.app.state.audit
    return recorder
