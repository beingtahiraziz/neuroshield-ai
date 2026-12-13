"""models package — importing this package registers every model on Base."""

from app.models.alert import Alert, AlertStatus, Severity
from app.models.audit_log import AuditLog
from app.models.flow import Flow, Verdict
from app.models.model_version import ModelVersion
from app.models.scenario import RunStatus, Scenario, ScenarioRun
from app.models.user import Role, User

__all__ = [
    "Alert",
    "AlertStatus",
    "AuditLog",
    "Flow",
    "ModelVersion",
    "Role",
    "RunStatus",
    "Scenario",
    "ScenarioRun",
    "Severity",
    "User",
    "Verdict",
]
