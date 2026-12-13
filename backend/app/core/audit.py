"""Reusable audit logging.

Every security-relevant event is recorded in ``audit_logs`` (append-only).
Other modules call :func:`log_audit` — e.g. the attack controller logs
``scenario_run_started`` / ``scenario_run_stopped`` with the scenario id
as ``target``. Callers pass the request-scoped session; the helper only
adds the row — the caller commits, so an audit entry never commits
without the action it describes.
"""

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def log_audit(
    db: Session,
    action: str,
    actor_id: int | None = None,
    target: str | None = None,
) -> AuditLog:
    """Insert one audit row (append-only). Caller commits the session."""
    entry = AuditLog(actor_id=actor_id, action=action, target=target)
    db.add(entry)
    return entry
