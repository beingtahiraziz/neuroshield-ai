"""Flows — Phase 5: score flows, list scored flows.

* ``POST /flows/score`` — score one 78-feature flow row with the trained
  model, record it, broadcast the verdict to ``/ws/live`` clients, and
  create an alert when the verdict is a high-confidence attack.
  Returns 503 (never a fake verdict) when no trained model is available,
  and 422 when the feature row is malformed.
* ``GET /flows`` / ``GET /flows/{flow_id}`` — flows scored during this
  process run (in-memory store; the same rows are also persisted to the
  DB when a session is available — see detection_service).

The ``/ws/live`` WebSocket is mounted in ``app/main.py`` at the
canonical path (see ``app/websockets/live.py``).
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models.user import User
from app.services import detection_service
from app.services.detection_service import ModelNotAvailableError
from app.websockets.broadcaster import broadcaster

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/flows", tags=["flows"])

# Module-level dependency singleton (B008: Depends() calls must not
# sit in parameter defaults).
_Db = Depends(get_db)
_CurrentUser = Depends(get_current_user)


class FlowScoreRequest(BaseModel):
    """One flow to score.

    Either ``features`` (78 floats in canonical schema order) or
    ``feature_dict`` (schema-keyed dict) must be supplied.
    """

    features: list[float] | None = Field(
        default=None, description="78 feature values in canonical schema order"
    )
    feature_dict: dict[str, float] | None = Field(
        default=None, description="feature values keyed by schema key"
    )
    flow_id: str | None = Field(default=None, description="caller-supplied id")
    src_ip: str | None = None
    dst_ip: str | None = None
    src_port: int | None = None
    dst_port: int | None = None
    protocol: str | None = None


class FlowScoreResponse(BaseModel):
    flow_id: str
    scored_at: str
    predicted_class: str
    confidence: float
    probabilities: dict[str, float]
    verdict: str
    model: str | None
    backend: str | None
    model_version: str | None
    data_source: str | None
    alert: dict[str, Any] | None
    persisted: bool = False
    db_flow_id: int | None = None
    # Explainability (ml/explain.py): top contributing features for this
    # verdict, or {"method": None, "top_features": [], "note": ...} when
    # no explanation could be computed. Never invented.
    explanation: dict[str, Any] | None = None


def _filter_flows(
    flows: list[dict[str, Any]],
    predicted_class: str | None,
    verdict: str | None,
    dst_port: int | None,
    search: str | None,
    date_from: str | None,
    date_to: str | None,
) -> list[dict[str, Any]]:
    """Apply the list filters to in-memory scored flows.

    ``search`` matches flow_id, src/dst IP and predicted class
    (case-insensitive substring). ``from``/``to`` bound ``scored_at``.
    """
    out = flows
    if predicted_class is not None:
        out = [f for f in out if f.get("predicted_class") == predicted_class]
    if verdict is not None:
        out = [f for f in out if str(f.get("verdict", "")).lower() == verdict.lower()]
    if dst_port is not None:
        out = [f for f in out if f.get("dst_port") == dst_port]
    if search:
        needle = search.lower()
        out = [
            f
            for f in out
            if needle in str(f.get("flow_id", "")).lower()
            or needle in str(f.get("src_ip") or "").lower()
            or needle in str(f.get("dst_ip") or "").lower()
            or needle in str(f.get("predicted_class", "")).lower()
        ]
    if date_from is not None:
        out = [f for f in out if str(f.get("scored_at", "")) >= date_from]
    if date_to is not None:
        out = [f for f in out if str(f.get("scored_at", "")) <= date_to]
    return out


def _flows_csv(flows: list[dict[str, Any]]) -> str:
    """CSV of scored flows (same columns as the dashboard export)."""
    import csv
    import io

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "flow_id",
            "scored_at",
            "src_ip",
            "dst_ip",
            "dst_port",
            "predicted_class",
            "confidence",
            "verdict",
            "model_version",
            "data_source",
        ]
    )
    for f in flows:
        writer.writerow(
            [
                f.get("flow_id"),
                f.get("scored_at"),
                f.get("src_ip"),
                f.get("dst_ip"),
                f.get("dst_port"),
                f.get("predicted_class"),
                f.get("confidence"),
                f.get("verdict"),
                f.get("model_version"),
                f.get("data_source"),
            ]
        )
    return buf.getvalue()


@router.post("/score", response_model=FlowScoreResponse)
async def score_flow_endpoint(
    payload: FlowScoreRequest, db: Session = _Db, user: User = _CurrentUser
) -> FlowScoreResponse:
    """Score one flow. Authenticated users only (any role): scoring
    persists flows and can raise alerts, so anonymous writes are
    refused with 401 (F-2, review 2026-12-21). The dashboard Model
    demo calls this signed-in via the API client, which attaches the
    stored Bearer <redacted> when one exists."""
    if payload.features is not None and payload.feature_dict is not None:
        raise HTTPException(
            status_code=422, detail="supply exactly one of features / feature_dict"
        )
    features: list[float] | dict[str, float] | None = (
        payload.features or payload.feature_dict
    )
    if features is None:
        raise HTTPException(
            status_code=422, detail="features or feature_dict is required"
        )
    if isinstance(features, list) and len(features) != 78:
        raise HTTPException(
            status_code=422, detail=f"expected 78 features, got {len(features)}"
        )
    try:
        result = detection_service.score_flow(
            features,
            flow_id=payload.flow_id,
            db=db,
            flow_meta={
                "src_ip": payload.src_ip,
                "dst_ip": payload.dst_ip,
                "dst_port": payload.dst_port,
                "protocol": payload.protocol,
            },
        )
    except ModelNotAvailableError as exc:
        raise HTTPException(
            status_code=503, detail=f"model unavailable: {exc}"
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # Broadcast must never fail the scoring request.
    try:
        await broadcaster.broadcast(
            {
                "type": "verdict",
                "flow_id": result["flow_id"],
                "scored_at": result["scored_at"],
                "predicted_class": result["predicted_class"],
                "confidence": result["confidence"],
                "verdict": result["verdict"],
                "model_version": result["model_version"],
                "alert": result["alert"],
                "explanation": result.get("explanation"),
                # Dashboard-shaped copy of the verdict (frontend Flow type:
                # id / captured_at / lowercase verdict) so WS clients do
                # not have to re-map the flat backend fields.
                "flow": {
                    "id": result["flow_id"],
                    "captured_at": result["scored_at"],
                    "src_ip": result.get("src_ip"),
                    "dst_ip": result.get("dst_ip"),
                    "dst_port": result.get("dst_port") or 0,
                    "predicted_class": result["predicted_class"],
                    "confidence": result["confidence"],
                    "verdict": str(result["verdict"]).lower(),
                    "model_version_id": result.get("model_version"),
                },
            }
        )
    except Exception:
        logger.exception("ws broadcast failed for flow %s", result["flow_id"])
    return FlowScoreResponse(**result)


@router.get("")
def list_flows(
    predicted_class: str | None = None,
    flow_class: str | None = Query(default=None, alias="class"),
    verdict: str | None = None,
    dst_port: int | None = None,
    search: str | None = None,
    date_from: str | None = Query(default=None, alias="from"),
    date_to: str | None = Query(default=None, alias="to"),
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    """List scored flows with filters + pagination.

    Filters: ``predicted_class`` (also accepted as ``class``),
    ``verdict``, ``dst_port``, ``search`` (flow id / IPs / class
    substring), ``from``/``to`` (``scored_at`` bounds). The envelope
    carries both ``flows``/``count`` (backend convention) and
    ``items``/``total`` (what the Next.js dashboard client accepts), so
    either consumer works.
    """
    effective_class = predicted_class or flow_class
    flows = _filter_flows(
        detection_service.list_recent_flows(limit=10000),
        effective_class,
        verdict,
        dst_port,
        search,
        date_from,
        date_to,
    )
    total = len(flows)
    page = flows[offset : offset + limit] if limit > 0 else flows[offset:]
    return {
        "flows": page,
        "items": page,
        "count": len(page),
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/export")
def export_flows(
    predicted_class: str | None = None,
    verdict: str | None = None,
    dst_port: int | None = None,
    search: str | None = None,
):
    """Download scored flows as CSV (same filters as GET /flows)."""
    from fastapi.responses import PlainTextResponse

    flows = _filter_flows(
        detection_service.list_recent_flows(limit=10000),
        predicted_class,
        verdict,
        dst_port,
        search,
        None,
        None,
    )
    return PlainTextResponse(
        _flows_csv(flows),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="neuroshield-flows.csv"'},
    )


@router.get("/{flow_id}")
def get_flow(flow_id: str) -> dict[str, Any]:
    flow = detection_service.get_flow(flow_id)
    if flow is None:
        raise HTTPException(status_code=404, detail=f"flow {flow_id} not found")
    return flow
