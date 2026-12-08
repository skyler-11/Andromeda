"""Audit trail storage. The table exists in every database, enabled or not, like all migrations."""

from datetime import datetime

from sqlalchemy import CheckConstraint, Identity, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.modules.audit.constants import DETAILS_MAX_LENGTH
from app.platform.database import Base, UtcDateTime


class AuditEntry(Base):
    __tablename__ = "audit_events"
    __table_args__ = (CheckConstraint("outcome IN ('success', 'failure')", name="outcome"),)

    id: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    occurred_at: Mapped[datetime] = mapped_column(UtcDateTime, index=True)
    action: Mapped[str] = mapped_column(String(100), index=True)
    outcome: Mapped[str] = mapped_column(String(10))
    # No foreign key: the trail must outlive, and never block changes to, the records it names.
    actor_id: Mapped[int | None] = mapped_column(Integer, index=True)
    actor_username: Mapped[str | None] = mapped_column(String(150))
    target_type: Mapped[str | None] = mapped_column(String(50))
    target_id: Mapped[str | None] = mapped_column(String(100))
    request_id: Mapped[str | None] = mapped_column(String(64))
    client_ip: Mapped[str | None] = mapped_column(String(45))
    details: Mapped[str | None] = mapped_column(String(DETAILS_MAX_LENGTH))
