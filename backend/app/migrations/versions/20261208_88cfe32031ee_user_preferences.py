"""user preferences

Revision ID: 88cfe32031ee
Revises: ddae3a802dd4
Create Date: 2026-12-08 16:03:56.115180
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "88cfe32031ee"
down_revision: str | None = "ddae3a802dd4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("auth_users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("preferences", sa.String(length=1000), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("auth_users", schema=None) as batch_op:
        batch_op.drop_column("preferences")
