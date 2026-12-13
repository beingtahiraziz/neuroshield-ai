"""Flow model — one classified network flow (see docs/database.md).

Sandbox traffic only: src/dst are sandbox IPs, never real-world traffic.
``raw_features`` holds the CICFlowMeter feature row as JSON so the exact
input to the model is preserved for replay; it contains no personal data.
"""

import enum
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, Float, ForeignKey, Index, Integer, String
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.alert import Alert
    from app.models.model_version import ModelVersion


class Verdict(str, enum.Enum):
    BENIGN = "benign"
    ATTACK = "attack"


class Flow(Base, TimestampMixin):
    __tablename__ = "flows"
    __table_args__ = (
        Index("ix_flows_captured_at", "captured_at"),
        Index("ix_flows_predicted_class", "predicted_class"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    captured_at: Mapped[datetime] = mapped_column(nullable=False)
    src_ip: Mapped[str] = mapped_column(String(45), nullable=False)
    dst_ip: Mapped[str] = mapped_column(String(45), nullable=False)
    dst_port: Mapped[int] = mapped_column(Integer, nullable=False)
    predicted_class: Mapped[str] = mapped_column(String(64), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    verdict: Mapped[Verdict] = mapped_column(
        SAEnum(Verdict, native_enum=False), nullable=False
    )
    model_version_id: Mapped[int | None] = mapped_column(
        ForeignKey("model_versions.id", ondelete="SET NULL"), nullable=True
    )
    # Raw CICFlowMeter feature row (JSON) — reference to the exact model input.
    raw_features: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    model_version: Mapped["ModelVersion | None"] = relationship(
        "ModelVersion", back_populates="flows"
    )
    alerts: Mapped[list["Alert"]] = relationship(
        "Alert", back_populates="flow", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:  # pragma: no cover - debug helper
        return (
            f"Flow(id={self.id!r}, predicted_class={self.predicted_class!r}, "
            f"verdict={self.verdict.value!r})"
        )
