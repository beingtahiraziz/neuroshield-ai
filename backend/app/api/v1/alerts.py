"""Alerts — Phase 5 (detection-related endpoints only).

Alerts are created by the detection service when a flow is classified as
an attack with confidence >= ALERT_CONFIDENCE_THRESHOLD (default 0.8).
This module lists them and supports triage. Records live in the
process-local store (see detection_service); only alerts actually
created by scoring are ever returned.

List filters: ``status``, ``severity``, ``predicted_class`` (also
``class``), ``search`` (alert id / flow id / class substring), plus
``limit``/``offset`` pagination. ``GET /alerts/export`` downloads the
filtered alerts as CSV. The envelope carries both ``alerts``/``count``
and ``items``/``total`` so the Next.js dashboard client accepts it.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel

from app.dependencies import get_current_user
from app.models.user import User
from app.services import detection_service

router = APIRouter(prefix="/alerts", tags=["alerts"])

# Module-level dependency singleton (B008: Depends() calls must not
# sit in parameter defaults).
_CurrentUser = Depends(get_current_user)


class TriageRequest(BaseModel):
    # Statuses match app.models.alert.AlertStatus (new/triaged/resolved),
    # plus "false_positive", which is an API-level triage outcome recorded
    # in the process-local alert record only (no DB enum value for it).
    status: str
    notes: str | None = None
    triaged_by: str | None = None


VALID_STATUSES = {"new", "triaged", "resolved", "false_positive"}


def _filter_alerts(
    alerts: list[dict[str, Any]],
    status: str | None,
    severity: str | None,
    predicted_class: str | None,
    search: str | None,
) -> list[dict[str, Any]]:
    out = alerts
    if status is not None:
        out = [a for a in out if a.get("status") == status]
    if severity is not None:
        out = [a for a in out if str(a.get("severity", "")).lower() == severity.lower()]
    if predicted_class is not None:
        out = [a for a in out if a.get("predicted_class") == predicted_class]
    if search:
        needle = search.lower()
        out = [
            a
            for a in out
            if needle in str(a.get("alert_id", "")).lower()
            or needle in str(a.get("flow_id", "")).lower()
            or needle in str(a.get("predicted_class", "")).lower()
        ]
    return out


def _alerts_csv(alerts: list[dict[str, Any]]) -> str:
    import csv
    import io

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "alert_id",
            "flow_id",
            "predicted_class",
            "confidence",
            "severity",
            "status",
            "created_at",
            "model_version",
            "data_source",
        ]
    )
    for a in alerts:
        writer.writerow(
            [
                a.get("alert_id"),
                a.get("flow_id"),
                a.get("predicted_class"),
                a.get("confidence"),
                a.get("severity"),
                a.get("status"),
                a.get("created_at"),
                a.get("model_version"),
                a.get("data_source"),
            ]
        )
    return buf.getvalue()


@router.get("")
def list_alerts(
    limit: int = 100,
    offset: int = 0,
    status: str | None = None,
    severity: str | None = None,
    predicted_class: str | None = None,
    alert_class: str | None = Query(default=None, alias="class"),
    search: str | None = None,
) -> dict[str, Any]:
    alerts = _filter_alerts(
        detection_service.list_alerts(limit=10000),
        status,
        severity,
        predicted_class or alert_class,
        search,
    )
    total = len(alerts)
    page = alerts[offset : offset + limit] if limit > 0 else alerts[offset:]
    return {
        "alerts": page,
        "items": page,
        "count": len(page),
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/export")
def export_alerts(
    status: str | None = None,
    severity: str | None = None,
    predicted_class: str | None = None,
    search: str | None = None,
) -> PlainTextResponse:
    """Download alerts as CSV (same filters as GET /alerts)."""
    alerts = _filter_alerts(
        detection_service.list_alerts(limit=10000),
        status,
        severity,
        predicted_class,
        search,
    )
    return PlainTextResponse(
        _alerts_csv(alerts),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="neuroshield-alerts.csv"'
        },
    )


@router.get("/{alert_id}")
def get_alert(alert_id: str) -> dict[str, Any]:
    alert = detection_service.get_alert(alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"alert {alert_id} not found")
    return alert


@router.post("/{alert_id}/triage")
def triage_alert(
    alert_id: str, payload: TriageRequest, user: User = _CurrentUser
) -> dict[str, Any]:
    """Triage an alert. Authenticated users only (any role): triage is a
    state change on a security record, so anonymous writes are refused
    with 401 (F-1, review 2026-12-21)."""
    if payload.status not in VALID_STATUSES:
        raise HTTPException(
            status_code=422,
            detail=f"invalid status; use one of {sorted(VALID_STATUSES)}",
        )
    alert = detection_service.get_alert(alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"alert {alert_id} not found")
    alert["status"] = payload.status
    if payload.notes is not None:
        alert["notes"] = payload.notes
    if payload.triaged_by is not None:
        alert["triaged_by"] = payload.triaged_by
    return alert
