"""AuditLog model — append-only: actor, action, target, created_at.

Append-only by convention: no update/delete endpoints ever touch this
table, and application code only ever INSERTs (see app/core/audit.py).
``actor_id`` is NULL for unauthenticated events (e.g. failed logins).
``target`` is a free-form identifier such as an email address or
``scenario:12`` — never a secret.
"""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.user import User


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    target: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # created_at only — audit rows are never updated.
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    actor: Mapped["User | None"] = relationship("User", back_populates="audit_entries")

    def __repr__(self) -> str:  # pragma: no cover - debug helper
        return (
            f"AuditLog(id={self.id!r}, action={self.action!r}, target={self.target!r})"
        )
