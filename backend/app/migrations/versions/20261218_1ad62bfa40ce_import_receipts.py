"""Store successful spreadsheet import receipts in the import transaction."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "1ad62bfa40ce"
down_revision: str | None = "c311a7d293b1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "import_receipts",
        sa.Column("actor_id", sa.Integer(), nullable=False),
        sa.Column("import_key", sa.String(50), nullable=False),
        sa.Column("operation_id", sa.String(32), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("skip_invalid", sa.Boolean(), nullable=False),
        sa.Column("saved", sa.Integer(), nullable=False),
        sa.Column("skipped", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint(
            "actor_id", "import_key", "operation_id", name=op.f("pk_import_receipts")
        ),
    )


def downgrade() -> None:
    op.drop_table("import_receipts")
