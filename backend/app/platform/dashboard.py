"""Home dashboard: stat cards contributed by the platform, enabled modules and app features.

Providers run inside the request's database session and must check the user's role themselves,
returning no cards the user may not see. Keep queries cheap: the home page calls this on load.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from sqlalchemy.orm import Session

from app.platform.auth.service import Principal
from app.platform.responses import ApiModel

CardTone = Literal["neutral", "info", "success", "warning", "danger"]


class DashboardCard(ApiModel):
    # Stable identifier; the frontend may choose an icon by it.
    key: str
    label: str
    value: int
    tone: CardTone = "neutral"
    description: str | None = None
    # Frontend route to open for details, e.g. "/admin/users".
    href: str | None = None


class DashboardData(ApiModel):
    cards: list[DashboardCard]


@dataclass(frozen=True)
class DashboardContext:
    session: Session
    user: Principal
    now: datetime


CardProvider = Callable[[DashboardContext], list[DashboardCard]]
