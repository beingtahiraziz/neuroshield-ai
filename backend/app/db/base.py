"""SQLAlchemy declarative base — Phase 5 models import Base from here.

All models share ``id`` (integer PK) plus ``created_at`` / ``updated_at``
timestamps via :class:`TimestampMixin`. Timestamps are timezone-aware
(``DateTime(timezone=True)``) and default server-side so they are correct
on both PostgreSQL and SQLite.
"""

from datetime import datetime

from sqlalchemy import DateTime, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    """Shared declarative base for every NeuroShield model."""


class TimestampMixin:
    """created_at / updated_at columns, server-side defaults."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
