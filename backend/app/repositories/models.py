import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
    desc,
    false,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

UNIQUE_EMAIL_INDEX = "uq_users_email_lower"
UNIQUE_EVENT_CODE = "uq_events_event_code"
EVENT_HAS_BOOKINGS_FK = "fk_bookings_event_id_events"
BOOKING_CONFIRMED = "confirmed"
BOOKING_CANCELLED = "cancelled"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320))
    password_hash: Mapped[str] = mapped_column(String(255))
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())

    __table_args__ = (Index(UNIQUE_EMAIL_INDEX, func.lower(email), unique=True),)


class Event(Base):
    __tablename__ = "events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_code: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(200))
    venue: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(50))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ticket_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    seats_available: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        UniqueConstraint("event_code", name=UNIQUE_EVENT_CODE),
        CheckConstraint(
            "event_code = upper(btrim(event_code)) AND char_length(event_code) >= 1",
            name="ck_events_event_code_normalised",
        ),
        CheckConstraint("btrim(name) <> ''", name="ck_events_name_not_blank"),
        CheckConstraint("btrim(venue) <> ''", name="ck_events_venue_not_blank"),
        CheckConstraint(
            "category = lower(btrim(category)) AND char_length(category) BETWEEN 1 AND 50",
            name="ck_events_category_normalised",
        ),
        CheckConstraint("ticket_price >= 0", name="ck_events_ticket_price_non_negative"),
        CheckConstraint("seats_available >= 0", name="ck_events_seats_available_non_negative"),
        Index("ix_events_starts_at", "starts_at"),
    )


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    event_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    tickets: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    total_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    booked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_bookings_user_id_users", ondelete="RESTRICT"
        ),
        ForeignKeyConstraint(
            ["event_id"], ["events.id"], name=EVENT_HAS_BOOKINGS_FK, ondelete="RESTRICT"
        ),
        CheckConstraint("tickets >= 1", name="ck_bookings_tickets_positive"),
        CheckConstraint("unit_price >= 0", name="ck_bookings_unit_price_non_negative"),
        CheckConstraint(
            "total_price = unit_price * tickets", name="ck_bookings_total_price_matches"
        ),
        CheckConstraint("status IN ('confirmed', 'cancelled')", name="ck_bookings_status_known"),
        CheckConstraint(
            "(status = 'confirmed' AND cancelled_at IS NULL)"
            " OR (status = 'cancelled' AND cancelled_at IS NOT NULL)",
            name="ck_bookings_cancelled_at_matches_status",
        ),
        Index("ix_bookings_user_id_booked_at", "user_id", desc(booked_at)),
        Index("ix_bookings_event_id", "event_id"),
    )
