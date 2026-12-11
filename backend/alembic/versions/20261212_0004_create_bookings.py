"""create bookings

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-12

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(), primary_key=True),  # D-39
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("event_id", sa.Uuid(), nullable=False),
        sa.Column("tickets", sa.Integer(), nullable=False),
        # D-38: prices are snapshotted at booking time, so later price changes don't alter them.
        sa.Column("unit_price", sa.Numeric(10, 2), nullable=False),
        sa.Column("total_price", sa.Numeric(10, 2), nullable=False),
        sa.Column("booked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_bookings_user_id_users", ondelete="RESTRICT"
        ),
        # D-26: an event with any booking (confirmed or cancelled) cannot be deleted.
        sa.ForeignKeyConstraint(
            ["event_id"], ["events.id"], name="fk_bookings_event_id_events", ondelete="RESTRICT"
        ),
        sa.CheckConstraint("tickets >= 1", name="ck_bookings_tickets_positive"),  # BKG-18
        sa.CheckConstraint("unit_price >= 0", name="ck_bookings_unit_price_non_negative"),
        sa.CheckConstraint(
            "total_price = unit_price * tickets", name="ck_bookings_total_price_matches"
        ),  # D-38
        sa.CheckConstraint(
            "status IN ('confirmed', 'cancelled')", name="ck_bookings_status_known"
        ),
        # A booking is cancelled exactly when it has a cancellation time (CAN-02).
        sa.CheckConstraint(
            "(status = 'confirmed' AND cancelled_at IS NULL)"
            " OR (status = 'cancelled' AND cancelled_at IS NOT NULL)",
            name="ck_bookings_cancelled_at_matches_status",
        ),
    )
    # "My bookings", newest first (D-35).
    op.create_index(
        "ix_bookings_user_id_booked_at", "bookings", ["user_id", sa.text("booked_at DESC")]
    )
    # Lets the RESTRICT check on event delete, and per-event lookups, avoid a full table scan.
    op.create_index("ix_bookings_event_id", "bookings", ["event_id"])


def downgrade() -> None:
    op.drop_index("ix_bookings_event_id", table_name="bookings")
    op.drop_index("ix_bookings_user_id_booked_at", table_name="bookings")
    op.drop_table("bookings")
