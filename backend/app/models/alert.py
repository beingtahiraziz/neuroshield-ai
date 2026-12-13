"""Alert model — alert linked to a flow, with triage status."""

import enum
from typing import TYPE_CHECKING

from sqlalchemy import Enum as SAEnum
from sqlalchemy import ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.flow import Flow
    from app.models.user import User


class Severity(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AlertStatus(str, enum.Enum):
    NEW = "new"
    TRIAGED = "triaged"
    RESOLVED = "resolved"


class Alert(Base, TimestampMixin):
    __tablename__ = "alerts"
    __table_args__ = (Index("ix_alerts_status", "status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    flow_id: Mapped[int] = mapped_column(
        ForeignKey("flows.id", ondelete="CASCADE"), nullable=False, index=True
    )
    severity: Mapped[Severity] = mapped_column(
        SAEnum(Severity, native_enum=False), nullable=False
    )
    status: Mapped[AlertStatus] = mapped_column(
        SAEnum(AlertStatus, native_enum=False),
        default=AlertStatus.NEW,
        nullable=False,
    )
    triaged_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    flow: Mapped["Flow"] = relationship("Flow", back_populates="alerts")
    triaged_by_user: Mapped["User | None"] = relationship(
        "User", back_populates="alerts_triaged"
    )

    def __repr__(self) -> str:  # pragma: no cover - debug helper
        return f"Alert(id={self.id!r}, flow_id={self.flow_id!r}, status={self.status.value!r})"
