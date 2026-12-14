"""User model — roles: admin / instructor / trainee (see docs/database.md).

The password is stored ONLY as a bcrypt hash (``password_hash``); the
plaintext password never reaches the database. See app/core/security.py.
"""

import enum
from typing import TYPE_CHECKING

from sqlalchemy import Enum as SAEnum
from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.alert import Alert
    from app.models.audit_log import AuditLog
    from app.models.scenario import Scenario, ScenarioRun


class Role(str, enum.Enum):
    ADMIN = "admin"
    INSTRUCTOR = "instructor"
    TRAINEE = "trainee"


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    # Optional handle (e.g. "@Tahir123") — login accepts email OR username.
    username: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[Role] = mapped_column(
        SAEnum(Role, native_enum=False), default=Role.TRAINEE, nullable=False
    )

    # Relationships
    scenarios_created: Mapped[list["Scenario"]] = relationship(
        "Scenario", back_populates="created_by_user"
    )
    scenario_runs_started: Mapped[list["ScenarioRun"]] = relationship(
        "ScenarioRun", back_populates="started_by_user"
    )
    alerts_triaged: Mapped[list["Alert"]] = relationship(
        "Alert", back_populates="triaged_by_user"
    )
    audit_entries: Mapped[list["AuditLog"]] = relationship(
        "AuditLog", back_populates="actor"
    )

    def __repr__(self) -> str:  # pragma: no cover - debug helper
        return f"User(id={self.id!r}, email={self.email!r}, role={self.role.value!r})"
