"""Small platform-wide state that must survive restarts, such as maintenance mode."""

from datetime import datetime

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.platform.database import Base, UtcDateTime


class AppState(Base):
    __tablename__ = "app_state"

    # Column names avoid KEY and VALUE, which are keywords in some databases.
    key: Mapped[str] = mapped_column("state_key", String(100), primary_key=True)
    value: Mapped[str] = mapped_column("state_value", Text)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime)
    updated_by: Mapped[str | None] = mapped_column(String(150))
