"""Alerts raised by the monitor's rules. Kept in the database so the history survives restarts."""

from datetime import datetime

from sqlalchemy import Identity, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.platform.database import Base, UtcDateTime


class OpsAlert(Base):
    __tablename__ = "ops_alerts"
    __table_args__ = (Index("ix_ops_alerts_rule_subject_status", "rule", "subject", "status"),)

    id: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    # Stable rule name, e.g. "error_rate"; `subject` narrows it, e.g. the dependency name.
    rule: Mapped[str] = mapped_column(String(50))
    subject: Mapped[str] = mapped_column(String(100), default="")
    severity: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(10), index=True)
    message: Mapped[str] = mapped_column(String(500))
    value: Mapped[str | None] = mapped_column(String(100))
    opened_at: Mapped[datetime] = mapped_column(UtcDateTime)
    last_seen_at: Mapped[datetime] = mapped_column(UtcDateTime)
    resolved_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    acknowledged_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    acknowledged_by: Mapped[str | None] = mapped_column(String(150))
    # The highest severity an email was sent for, so a notice is not repeated every check.
    notified_severity: Mapped[str | None] = mapped_column(String(10))
