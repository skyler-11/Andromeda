"""Shared calendar.

Revision ID: c311a7d293b1
Revises: 5d3f8c21b7a4
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c311a7d293b1"
down_revision: str | None = "5d3f8c21b7a4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "calendar_events",
        sa.Column("id", sa.Integer(), sa.Identity(), nullable=False),
        sa.Column("title", sa.String(150), nullable=False),
        sa.Column("description", sa.String(2000), nullable=True),
        sa.Column("start_date", sa.String(10), nullable=False),
        sa.Column("end_date", sa.String(10), nullable=False),
        sa.Column("annual", sa.Boolean(), nullable=False),
        sa.Column("non_working", sa.Boolean(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_calendar_events")),
    )
    op.create_index(op.f("ix_calendar_events_start_date"), "calendar_events", ["start_date"])
    op.create_table(
        "calendar_exceptions",
        sa.Column("id", sa.Integer(), sa.Identity(), nullable=False),
        sa.Column("event_id", sa.Integer(), nullable=False),
        sa.Column("occurrence_date", sa.String(10), nullable=False),
        sa.Column("cancelled", sa.Boolean(), nullable=False),
        sa.Column("title", sa.String(150), nullable=True),
        sa.Column("description", sa.String(2000), nullable=True),
        sa.Column("start_date", sa.String(10), nullable=True),
        sa.Column("end_date", sa.String(10), nullable=True),
        sa.Column("non_working", sa.Boolean(), nullable=True),
        sa.ForeignKeyConstraint(
            ["event_id"],
            ["calendar_events.id"],
            name=op.f("fk_calendar_exceptions_event_id_calendar_events"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_calendar_exceptions")),
        sa.UniqueConstraint(
            "event_id", "occurrence_date", name=op.f("uq_calendar_exceptions_event_id")
        ),
    )
    op.create_index(op.f("ix_calendar_exceptions_event_id"), "calendar_exceptions", ["event_id"])
    op.create_table(
        "calendar_week",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("working_days", sa.String(13), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_calendar_week")),
    )


def downgrade() -> None:
    op.drop_table("calendar_week")
    op.drop_index(op.f("ix_calendar_exceptions_event_id"), table_name="calendar_exceptions")
    op.drop_table("calendar_exceptions")
    op.drop_index(op.f("ix_calendar_events_start_date"), table_name="calendar_events")
    op.drop_table("calendar_events")
