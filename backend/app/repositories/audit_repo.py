"""Audit repository — append-only audit inserts.

Thin persistence layer over :func:`app.core.audit.log_audit`; services
and routers should call ``log_audit`` directly.
"""
from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.models.audit_log import AuditLog

__all__ = ["log_audit", "AuditLog"]
