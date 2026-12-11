import uuid

from sqlalchemy import Boolean, Index, String, Uuid, false, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

UNIQUE_EMAIL_INDEX = "uq_users_email_lower"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(320))
    password_hash: Mapped[str] = mapped_column(String(255))
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())

    __table_args__ = (Index(UNIQUE_EMAIL_INDEX, func.lower(email), unique=True),)
