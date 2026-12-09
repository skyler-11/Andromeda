from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.orm import Session

from app.modules.audit.models import AuditEntry


@dataclass(frozen=True)
class AuditFilters:
    action: str | None = None
    outcome: str | None = None
    actor: str | None = None
    target_type: str | None = None
    target_id: str | None = None
    since: datetime | None = None
    until: datetime | None = None

    def clauses(self) -> list[ColumnElement[bool]]:
        clauses: list[ColumnElement[bool]] = []
        if self.action:
            clauses.append(AuditEntry.action == self.action)
        if self.outcome:
            clauses.append(AuditEntry.outcome == self.outcome)
        if self.actor:
            pattern = f"%{_escape_like(self.actor.lower())}%"
            clauses.append(func.lower(AuditEntry.actor_username).like(pattern, escape="\\"))
        if self.target_type:
            clauses.append(AuditEntry.target_type == self.target_type)
        if self.target_id:
            clauses.append(AuditEntry.target_id == self.target_id)
        if self.since:
            clauses.append(AuditEntry.occurred_at >= self.since)
        if self.until:
            clauses.append(AuditEntry.occurred_at < self.until)
        return clauses


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class AuditRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def events(
        self, filters: AuditFilters, offset: int, limit: int
    ) -> tuple[list[AuditEntry], int]:
        clauses = filters.clauses()
        total = self.session.scalar(select(func.count(AuditEntry.id)).where(*clauses)) or 0
        rows = self.session.scalars(
            select(AuditEntry)
            .where(*clauses)
            .order_by(AuditEntry.occurred_at.desc(), AuditEntry.id.desc())
            .offset(offset)
            .limit(limit)
        ).all()
        return list(rows), total

    def count(self, filters: AuditFilters) -> int:
        return self.session.scalar(select(func.count(AuditEntry.id)).where(*filters.clauses())) or 0

    def export(self, filters: AuditFilters, limit: int) -> list[AuditEntry]:
        statement = (
            select(AuditEntry)
            .where(*filters.clauses())
            .order_by(AuditEntry.occurred_at, AuditEntry.id)
            .limit(limit)
        )
        return list(self.session.scalars(statement).all())

    def actions(self) -> list[str]:
        statement = select(AuditEntry.action).distinct().order_by(AuditEntry.action)
        return list(self.session.scalars(statement).all())

    def delete_before(self, cutoff: datetime) -> int:
        """Delete without committing, so the caller can audit the deletion in one transaction."""
        result = self.session.execute(delete(AuditEntry).where(AuditEntry.occurred_at < cutoff))
        return int(getattr(result, "rowcount", 0) or 0)

    def purge_before(self, cutoff: datetime) -> int:
        removed = self.delete_before(cutoff)
        self.session.commit()
        return removed
