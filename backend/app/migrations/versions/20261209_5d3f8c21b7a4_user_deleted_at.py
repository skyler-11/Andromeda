"""user deleted_at

Revision ID: 5d3f8c21b7a4
Revises: 9421288ee4ca
Create Date: 2026-12-09 14:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5d3f8c21b7a4"
down_revision: str | None = "9421288ee4ca"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Nullable without a default: existing accounts are simply not deleted.
    with op.batch_alter_table("auth_users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("deleted_at", sa.TIMESTAMP(), nullable=True))


def downgrade() -> None:
    # Anonymised accounts stay anonymised and inactive; only the marker is lost.
    with op.batch_alter_table("auth_users", schema=None) as batch_op:
        batch_op.drop_column("deleted_at")
