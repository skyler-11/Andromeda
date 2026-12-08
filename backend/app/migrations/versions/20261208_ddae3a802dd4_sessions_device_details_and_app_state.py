"""sessions device details and app state

Revision ID: ddae3a802dd4
Revises: 42cd0f41fdb3
Create Date: 2026-12-08 15:22:27.525439
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "ddae3a802dd4"
down_revision: str | None = "42cd0f41fdb3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "app_state",
        sa.Column("state_key", sa.String(length=100), nullable=False),
        sa.Column("state_value", sa.Text(), nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(), nullable=False),
        sa.Column("updated_by", sa.String(length=150), nullable=True),
        sa.PrimaryKeyConstraint("state_key", name=op.f("pk_app_state")),
    )
    with op.batch_alter_table("auth_sessions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("user_agent", sa.String(length=300), nullable=True))
        batch_op.add_column(sa.Column("ip_address", sa.String(length=45), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("auth_sessions", schema=None) as batch_op:
        batch_op.drop_column("ip_address")
        batch_op.drop_column("user_agent")

    op.drop_table("app_state")
