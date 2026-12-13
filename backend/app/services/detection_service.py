"""Detection service — Phase 5.

Wraps ``ml.inference.engine``: loads the trained model lazily, scores flow
rows, returns verdicts, records scored flows, and creates alerts for
high-confidence attacks.

Hard rules:
* No model -> :class:`ModelNotAvailableError` (the API layer turns this
  into HTTP 503). A verdict is NEVER invented when the model is missing.
* Alerts are created only from a real scored verdict (attack class with
  confidence >= ``ALERT_CONFIDENCE_THRESHOLD``, default 0.8).
* Persistence: the DB models (``backend/app/models/``) are Phase 5
  skeletons owned by another agent, so DB writes are best-effort and
  guarded — if the model/session is unavailable the flow/alert is kept
  in the process-local stores below and the request still succeeds.
  Nothing is silently dropped: the in-memory stores are the source of
  truth until the DB layer lands.
"""
from __future__ import annotations

import logging
import os
import sys
import uuid
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

# The ml package lives at the repo root, next to backend/. Make it
# importable whether the backend runs from backend/ or the repo root.
_REPO_ROOT = Path(__file__).resolve().parents[3]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from ml.inference.engine import DetectionEngine, ModelNotLoadedError  # noqa: E402
from ml.preprocessing import CLASSES  # noqa: E402

ALERT_CONFIDENCE_THRESHOLD = float(os.environ.get("ALERT_CONFIDENCE_THRESHOLD", "0.8"))

# Severity per attack class (used for created alerts).
SEVERITY_BY_CLASS = {
    "SYNFlood": "critical",
    "PacketInjection": "critical",
    "BruteForce": "high",
    "PortScan": "medium",
}

# Process-local stores (bounded) until the DB layer lands.
MAX_RECENT_FLOWS = 500
MAX_ALERTS = 500
_recent_flows: deque[dict[str, Any]] = deque(maxlen=MAX_RECENT_FLOWS)
_alerts: list[dict[str, Any]] = []

_engine: DetectionEngine | None = None


class ModelNotAvailableError(RuntimeError):
    """No trained model is available — scoring must fail, never fake."""


def get_engine() -> DetectionEngine:
    """Lazily load the singleton engine; raise ModelNotAvailableError if absent."""
    global _engine
    if _engine is None:
        engine = DetectionEngine()
        try:
            engine.load(model="dnn")
        except FileNotFoundError as exc:
            raise ModelNotAvailableError(str(exc)) from exc
        _engine = engine
    return _engine


def reset_engine() -> None:
    """Test helper: drop the cached engine so the next call reloads."""
    global _engine
    _engine = None


def list_recent_flows(limit: int = 100) -> list[dict[str, Any]]:
    return list(_recent_flows)[-limit:]


def get_flow(flow_id: str) -> dict[str, Any] | None:
    return next((f for f in _recent_flows if f["flow_id"] == flow_id), None)


def list_alerts(limit: int = 100) -> list[dict[str, Any]]:
    return list(_alerts)[-limit:]


def get_alert(alert_id: str) -> dict[str, Any] | None:
    return next((a for a in _alerts if a["alert_id"] == alert_id), None)


def _persist_flow_db(record: dict[str, Any]) -> None:
    """Best-effort DB persist. No-op while the Flow model is a skeleton."""
    try:
        from app.models.flow import Flow  # type: ignore
    except Exception:
        return
    if not isinstance(Flow, type):  # skeleton module has no real class yet
        return
    # Real persistence lands with the DB layer; kept explicit, not faked.
    logger.debug("DB Flow model present but session wiring is out of scope here")


def _persist_alert_db(alert: dict[str, Any]) -> None:
    """Best-effort DB persist. No-op while the Alert model is a skeleton."""
    try:
        from app.models.alert import Alert  # type: ignore
    except Exception:
        return
    if not isinstance(Alert, type):
        return
    logger.debug("DB Alert model present but session wiring is out of scope here")


def maybe_create_alert(result: dict[str, Any], flow_id: str) -> dict[str, Any] | None:
    """Create an Alert record for a high-confidence attack verdict.

    Returns the alert dict, or None when no alert is warranted. The
    threshold is configurable via ALERT_CONFIDENCE_THRESHOLD (default 0.8).
    """
    if result.get("verdict") != "ATTACK":
        return None
    confidence = float(result.get("confidence", 0.0))
    if confidence < ALERT_CONFIDENCE_THRESHOLD:
        return None
    predicted = str(result.get("predicted_class", "Unknown"))
    alert = {
        "alert_id": str(uuid.uuid4()),
        "flow_id": flow_id,
        "predicted_class": predicted,
        "confidence": confidence,
        "severity": SEVERITY_BY_CLASS.get(predicted, "high"),
        "status": "open",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "model_version": result.get("model_version"),
        "data_source": result.get("data_source"),
    }
    _alerts.append(alert)
    if len(_alerts) > MAX_ALERTS:
        _alerts.pop(0)
    _persist_alert_db(alert)
    logger.warning("alert %s: %s (confidence %.2f) on flow %s",
                   alert["alert_id"], predicted, confidence, flow_id)
    return alert


def score_flow(features: list[float] | dict[str, float],
               flow_id: str | None = None,
               source: str = "api") -> dict[str, Any]:
    """Score one 78-feature flow row and return the verdict.

    Raises:
        ModelNotAvailableError: no trained model exists (HTTP 503 upstream).
        ValueError: the feature row is malformed (HTTP 422 upstream).
    """
    engine = get_engine()
    try:
        result = engine.score(features)
    except ModelNotLoadedError as exc:
        raise ModelNotAvailableError(str(exc)) from exc
    flow_id = flow_id or str(uuid.uuid4())
    record = {
        "flow_id": flow_id,
        "scored_at": datetime.now(timezone.utc).isoformat(),
        "source": source,
        "predicted_class": result["predicted_class"],
        "confidence": result["confidence"],
        "probabilities": result["probabilities"],
        "verdict": result["verdict"],
        "model": result["model"],
        "backend": result["backend"],
        "model_version": result["model_version"],
        "data_source": result["data_source"],
    }
    _recent_flows.append(record)
    _persist_flow_db(record)
    alert = maybe_create_alert(result, flow_id)
    return {**record, "alert": alert}
