"""Alerts — Phase 5 (detection-related endpoints only).

Alerts are created by the detection service when a flow is classified as
an attack with confidence >= ALERT_CONFIDENCE_THRESHOLD (default 0.8).
This module lists them and supports triage. Records live in the
process-local store until the DB layer lands (see detection_service);
only alerts actually created by scoring are ever returned.
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services import detection_service

router = APIRouter(prefix="/alerts", tags=["alerts"])


class TriageRequest(BaseModel):
    status: str  # open | investigating | resolved | false_positive
    notes: str | None = None
    triaged_by: str | None = None


VALID_STATUSES = {"open", "investigating", "resolved", "false_positive"}


@router.get("")
def list_alerts(limit: int = 100, status: str | None = None) -> dict[str, Any]:
    alerts = detection_service.list_alerts(limit=limit)
    if status is not None:
        alerts = [a for a in alerts if a["status"] == status]
    return {"alerts": alerts, "count": len(alerts)}


@router.get("/{alert_id}")
def get_alert(alert_id: str) -> dict[str, Any]:
    alert = detection_service.get_alert(alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"alert {alert_id} not found")
    return alert


@router.post("/{alert_id}/triage")
def triage_alert(alert_id: str, payload: TriageRequest) -> dict[str, Any]:
    if payload.status not in VALID_STATUSES:
        raise HTTPException(status_code=422, detail=f"invalid status; use one of {sorted(VALID_STATUSES)}")
    alert = detection_service.get_alert(alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail=f"alert {alert_id} not found")
    alert["status"] = payload.status
    if payload.notes is not None:
        alert["notes"] = payload.notes
    if payload.triaged_by is not None:
        alert["triaged_by"] = payload.triaged_by
    return alert
