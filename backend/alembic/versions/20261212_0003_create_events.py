"""create events

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-12

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "events",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("event_code", sa.String(20), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("venue", sa.String(200), nullable=False),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ticket_price", sa.Numeric(10, 2), nullable=False),
        sa.Column("seats_available", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        # D-18: stored trimmed and upper-cased, so a plain unique constraint is case-insensitive.
        sa.UniqueConstraint("event_code", name="uq_events_event_code"),
        sa.CheckConstraint(
            "event_code = upper(btrim(event_code)) AND char_length(event_code) >= 1",
            name="ck_events_event_code_normalised",
        ),
        sa.CheckConstraint("btrim(name) <> ''", name="ck_events_name_not_blank"),
        sa.CheckConstraint("btrim(venue) <> ''", name="ck_events_venue_not_blank"),
        # D-17: free text, trimmed and lower-cased, 1-50 characters.
        sa.CheckConstraint(
            "category = lower(btrim(category)) AND char_length(category) BETWEEN 1 AND 50",
            name="ck_events_category_normalised",
        ),
        sa.CheckConstraint("ticket_price >= 0", name="ck_events_ticket_price_non_negative"),  # D-21
        sa.CheckConstraint(
            "seats_available >= 0", name="ck_events_seats_available_non_negative"
        ),  # D-20
    )
    # The upcoming list and search filter and sort by start time.
    op.create_index("ix_events_starts_at", "events", ["starts_at"])


def downgrade() -> None:
    op.drop_index("ix_events_starts_at", table_name="events")
    op.drop_table("events")
