import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
    false,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

UNIQUE_EMAIL_INDEX = "uq_users_email_lower"
UNIQUE_EVENT_CODE = "uq_events_event_code"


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
