"""Flows — Phase 5: score flows, list scored flows.

* ``POST /flows/score`` — score one 78-feature flow row with the trained
  model, record it, broadcast the verdict to ``/ws/live`` clients, and
  create an alert when the verdict is a high-confidence attack.
  Returns 503 (never a fake verdict) when no trained model is available,
  and 422 when the feature row is malformed.
* ``GET /flows`` / ``GET /flows/{flow_id}`` — flows scored during this
  process run (in-memory until the DB layer lands; see detection_service).

The ``/ws/live`` WebSocket routes are mounted here (see
``app/websockets/live.py``) so the app serves them at ``/api/v1/ws/live``
without touching ``main.py``.
"""
from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services import detection_service
from app.services.detection_service import ModelNotAvailableError
from app.websockets.broadcaster import broadcaster
from app.websockets.live import router as _live_router

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/flows", tags=["flows"])

# Mount the /ws/live routes on this router (paths are NOT prefixed with
# /flows: routes appended directly to ``router.routes`` keep their own
# path, and the app adds only the /api/v1 prefix). Verified by tests.
router.routes.extend(_live_router.routes)


class FlowScoreRequest(BaseModel):
    """One flow to score.

    Either ``features`` (78 floats in canonical schema order) or
    ``feature_dict`` (schema-keyed dict) must be supplied.
    """

    features: list[float] | None = Field(
        default=None, description="78 feature values in canonical schema order")
    feature_dict: dict[str, float] | None = Field(
        default=None, description="feature values keyed by schema key")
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


@router.post("/score", response_model=FlowScoreResponse)
async def score_flow_endpoint(payload: FlowScoreRequest) -> FlowScoreResponse:
    if payload.features is not None and payload.feature_dict is not None:
        raise HTTPException(status_code=422, detail="supply exactly one of features / feature_dict")
    features: list[float] | dict[str, float] | None = payload.features or payload.feature_dict
    if features is None:
        raise HTTPException(status_code=422, detail="features or feature_dict is required")
    if isinstance(features, list) and len(features) != 78:
        raise HTTPException(status_code=422, detail=f"expected 78 features, got {len(features)}")
    try:
        result = detection_service.score_flow(features, flow_id=payload.flow_id)
    except ModelNotAvailableError as exc:
        raise HTTPException(status_code=503, detail=f"model unavailable: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    # Broadcast must never fail the scoring request.
    try:
        await broadcaster.broadcast({
            "type": "verdict",
            "flow_id": result["flow_id"],
            "scored_at": result["scored_at"],
            "predicted_class": result["predicted_class"],
            "confidence": result["confidence"],
            "verdict": result["verdict"],
            "model_version": result["model_version"],
            "alert": result["alert"],
        })
    except Exception:  # noqa: BLE001 - broadcast is best-effort
        logger.exception("ws broadcast failed for flow %s", result["flow_id"])
    return FlowScoreResponse(**result)


@router.get("")
def list_flows(limit: int = 100) -> dict[str, Any]:
    return {"flows": detection_service.list_recent_flows(limit=limit),
            "count": len(detection_service.list_recent_flows(limit=limit))}


@router.get("/{flow_id}")
def get_flow(flow_id: str) -> dict[str, Any]:
    flow = detection_service.get_flow(flow_id)
    if flow is None:
        raise HTTPException(status_code=404, detail=f"flow {flow_id} not found")
    return flow
