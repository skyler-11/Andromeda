"""The `requests` table. Removing this feature needs a migration that drops it (see README.md)."""

from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Identity, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.features.requests.constants import (
    NOTE_MAX,
    TITLE_MAX,
    RequestCategory,
    RequestStatus,
)
from app.platform.database import Base, UtcDateTime

_STATUSES = ", ".join(f"'{s.value}'" for s in RequestStatus)
_CATEGORIES = ", ".join(f"'{c.value}'" for c in RequestCategory)


class Request(Base):
    __tablename__ = "requests"
    __table_args__ = (
        CheckConstraint(f"status IN ({_STATUSES})", name="status"),
        CheckConstraint(f"category IN ({_CATEGORIES})", name="category"),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    title: Mapped[str] = mapped_column(String(TITLE_MAX))
    details: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), index=True)
    # Deleting an account removes its requests; deciders are kept as a name if their account goes.
    requester_id: Mapped[int] = mapped_column(
        ForeignKey("auth_users.id", ondelete="CASCADE"), index=True
    )
    decided_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("auth_users.id", ondelete="SET NULL")
    )
    decided_by_name: Mapped[str | None] = mapped_column(String(200))
    decision_note: Mapped[str | None] = mapped_column(String(NOTE_MAX))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime)
    decided_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
