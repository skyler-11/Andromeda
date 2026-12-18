"""Coordinate competing email delivery workers."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "6b8c395daf04"
down_revision: str | None = "1ad62bfa40ce"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("email_outbox", sa.Column("lease_until", sa.TIMESTAMP(), nullable=True))


def downgrade() -> None:
    op.drop_column("email_outbox", "lease_until")
