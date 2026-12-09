"""ops alerts

Revision ID: 9421288ee4ca
Revises: 8a9c735f1aa4
Create Date: 2026-12-09 10:52:38.406838
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "9421288ee4ca"
down_revision: str | None = "8a9c735f1aa4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ops_alerts",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("rule", sa.String(length=50), nullable=False),
        sa.Column("subject", sa.String(length=100), nullable=False),
        sa.Column("severity", sa.String(length=10), nullable=False),
        sa.Column("status", sa.String(length=10), nullable=False),
        sa.Column("message", sa.String(length=500), nullable=False),
        sa.Column("value", sa.String(length=100), nullable=True),
        sa.Column("opened_at", sa.TIMESTAMP(), nullable=False),
        sa.Column("last_seen_at", sa.TIMESTAMP(), nullable=False),
        sa.Column("resolved_at", sa.TIMESTAMP(), nullable=True),
        sa.Column("acknowledged_at", sa.TIMESTAMP(), nullable=True),
        sa.Column("acknowledged_by", sa.String(length=150), nullable=True),
        sa.Column("notified_severity", sa.String(length=10), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ops_alerts")),
    )
    with op.batch_alter_table("ops_alerts", schema=None) as batch_op:
        batch_op.create_index(
            "ix_ops_alerts_rule_subject_status", ["rule", "subject", "status"], unique=False
        )
        batch_op.create_index(batch_op.f("ix_ops_alerts_status"), ["status"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("ops_alerts", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_ops_alerts_status"))
        batch_op.drop_index("ix_ops_alerts_rule_subject_status")

    op.drop_table("ops_alerts")
