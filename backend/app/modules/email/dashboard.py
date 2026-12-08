from sqlalchemy import func, select

from app.modules.email.constants import EmailCardText, OutboxStatus
from app.modules.email.models import OutboxEmail
from app.platform.auth.models import ROLE_RANK, Role
from app.platform.dashboard import DashboardCard, DashboardContext


def email_cards(context: DashboardContext) -> list[DashboardCard]:
    if ROLE_RANK[context.user.role] < ROLE_RANK[Role.ADMIN]:
        return []
    rows = context.session.execute(
        select(OutboxEmail.status, func.count(OutboxEmail.id))
        .where(OutboxEmail.status.in_([OutboxStatus.PENDING, OutboxStatus.FAILED]))
        .group_by(OutboxEmail.status)
    ).all()
    counts = {status: int(total) for status, total in rows}
    failed = counts.get(OutboxStatus.FAILED, 0)
    pending = counts.get(OutboxStatus.PENDING, 0)
    return [
        DashboardCard(
            key="email_failed",
            label=EmailCardText.FAILED,
            value=failed,
            tone="danger" if failed else "success",
            description=EmailCardText.FAILED_HINT.format(pending=pending),
            href="/admin/email",
        )
    ]
