"""Successful imports, keyed by the caller, import definition and reviewed operation."""

from sqlalchemy import Boolean, String
from sqlalchemy.orm import Mapped, mapped_column

from app.platform.database import Base


class ImportReceipt(Base):
    __tablename__ = "import_receipts"

    actor_id: Mapped[int] = mapped_column(primary_key=True)
    import_key: Mapped[str] = mapped_column(String(50), primary_key=True)
    operation_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    sha256: Mapped[str] = mapped_column(String(64))
    skip_invalid: Mapped[bool] = mapped_column(Boolean)
    saved: Mapped[int]
    skipped: Mapped[int]
