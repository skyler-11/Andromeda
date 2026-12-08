from datetime import timedelta

from sqlalchemy import func, select

from app.modules.audit.constants import AuditCardText
from app.modules.audit.models import AuditEntry
from app.platform.auth.constants import AuthAuditActions
from app.platform.auth.models import ROLE_RANK, Role
from app.platform.dashboard import DashboardCard, DashboardContext


def audit_cards(context: DashboardContext) -> list[DashboardCard]:
    if ROLE_RANK[context.user.role] < ROLE_RANK[Role.ADMIN]:
        return []
    failed = (
        context.session.scalar(
            select(func.count(AuditEntry.id)).where(
                AuditEntry.action == AuthAuditActions.LOGIN,
                AuditEntry.outcome == "failure",
                AuditEntry.occurred_at >= context.now - timedelta(hours=24),
            )
        )
        or 0
    )
    return [
        DashboardCard(
            key="failed_sign_ins_24h",
            label=AuditCardText.FAILED_SIGN_INS,
            value=failed,
            tone="warning" if failed else "neutral",
            description=AuditCardText.FAILED_SIGN_INS_HINT,
            href="/admin/audit",
        )
    ]
