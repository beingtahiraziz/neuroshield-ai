"""ModelVersion model — version, measured metrics, file hash.

``metrics`` holds ONLY measured values (detection rate, false positive
rate, latency, ...). No invented or placeholder metrics are ever stored
here; a version is recorded only after a real evaluation run.
"""

from typing import TYPE_CHECKING

from sqlalchemy import JSON, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.flow import Flow


class ModelVersion(Base, TimestampMixin):
    __tablename__ = "model_versions"

    id: Mapped[int] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    # Measured metrics only, e.g. {"detection_rate": 0.97, "fpr": 0.02}.
    metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # SHA-256 hex digest of the model file, for integrity checks.
    file_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)

    flows: Mapped[list["Flow"]] = relationship("Flow", back_populates="model_version")

    def __repr__(self) -> str:  # pragma: no cover - debug helper
        return f"ModelVersion(id={self.id!r}, version={self.version!r})"
