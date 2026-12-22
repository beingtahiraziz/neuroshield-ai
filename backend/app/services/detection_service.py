"""Detection service — Phase 5.

Wraps ``ml.inference.engine`` (sklearn) with a pure-stdlib fallback:
when numpy / sklearn cannot be imported — or NEUROSHIELD_LIGHT_ENGINE=1
is set — the light engine (``ml.inference.light_engine``, weights JSON)
scores instead, with the same output contract. Loads the trained model
lazily, scores flow rows, returns verdicts, records scored flows, and
creates alerts for high-confidence attacks.

Hard rules:
* No model -> :class:`ModelNotAvailableError` (the API layer turns this
  into HTTP 503). A verdict is NEVER invented when the model is missing.
* Alerts are created only from a real scored verdict (attack class with
  confidence >= ``ALERT_CONFIDENCE_THRESHOLD``, default 0.8).
* Persistence: when the caller supplies a DB session, the scored flow
  (``app.models.flow.Flow``) and any alert (``app.models.alert.Alert``)
  are persisted. Any DB failure is caught, rolled back, logged, and the
  verdict is still returned from the process-local stores — a dead
  database must never lose a verdict or fake one.
"""

from __future__ import annotations

import logging
import os
import sys
import uuid
from collections import deque
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

# The ml package lives at the repo root, next to backend/. Make it
# importable whether the backend runs from backend/ or the repo root.
_REPO_ROOT = Path(__file__).resolve().parents[3]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from ml.inference.light_engine import (
    DEFAULT_WEIGHTS_PATH,
    LightDetectionEngine,
    LightModelNotLoadedError,
)

# The sklearn engine needs numpy / joblib / scikit-learn. On Vercel
# serverless those cannot be installed (250 MB function limit), so the
# import is optional: when it fails the light engine (pure stdlib,
# weights JSON) is used instead. The light engine is also forced with
# NEUROSHIELD_LIGHT_ENGINE=1 — see get_engine().
try:
    from ml.inference.engine import DetectionEngine, ModelNotLoadedError
except Exception as exc:  # noqa: BLE001 - any import failure means "no sklearn here"
    logger.warning(
        "sklearn inference engine unavailable (%s); "
        "falling back to the pure-stdlib light engine",
        exc,
    )
    DetectionEngine = None  # type: ignore[assignment]
    ModelNotLoadedError = None  # type: ignore[assignment]

# Exceptions meaning "no model loaded" from either engine. Built
# dynamically because the sklearn one may be None (see above); an
# empty tuple simply never matches.
_NOT_LOADED_EXCEPTIONS: tuple[type[BaseException], ...] = tuple(
    exc for exc in (ModelNotLoadedError, LightModelNotLoadedError) if exc is not None
)

try:
    from ml.explain import explain_flow as _explain_flow
except Exception:  # noqa: BLE001 - explainability is best-effort, never fatal
    _explain_flow = None  # type: ignore[assignment]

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


def _light_engine_forced() -> bool:
    """NEUROSHIELD_LIGHT_ENGINE=1 forces the pure-stdlib engine (testing /
    serverless). Read at call time so tests can toggle it per test."""
    return os.environ.get("NEUROSHIELD_LIGHT_ENGINE", "").strip().lower() in (
        "1",
        "true",
        "yes",
        "on",
    )


def get_engine() -> DetectionEngine:
    """Lazily load the singleton engine; raise ModelNotAvailableError if absent.

    Engine choice: the sklearn engine first, unless
    NEUROSHIELD_LIGHT_ENGINE=1 is set or the sklearn engine could not be
    imported (no numpy / sklearn in this runtime — e.g. Vercel
    serverless), in which case the pure-stdlib light engine is used.
    """
    global _engine
    if _engine is None:
        if _light_engine_forced() or DetectionEngine is None:
            engine = LightDetectionEngine()
            try:
                engine.load()
            except FileNotFoundError as exc:
                raise ModelNotAvailableError(str(exc)) from exc
            logger.info("detection engine: light (pure stdlib)")
        else:
            engine = DetectionEngine()
            try:
                engine.load(model="dnn")
            except FileNotFoundError as exc:
                # Source archives omit pickle/joblib model binaries by design.
                # The light weights are an export of the trained sklearn MLP,
                # so they preserve that model without a fake retrain.
                if (
                    engine.model_dir.resolve() != DEFAULT_WEIGHTS_PATH.parent.resolve()
                    or not DEFAULT_WEIGHTS_PATH.is_file()
                ):
                    raise ModelNotAvailableError(str(exc)) from exc
                engine = LightDetectionEngine()
                try:
                    engine.load()
                except (FileNotFoundError, ValueError) as light_exc:
                    raise ModelNotAvailableError(str(light_exc)) from light_exc
                logger.info(
                    "detection engine: light (sklearn MLP weights export; "
                    "pickle artefact not bundled)"
                )
            else:
                logger.info("detection engine: sklearn")
        _engine = engine
    return _engine


def reset_engine() -> None:
    """Test helper: drop the cached engine so the next call reloads."""
    global _engine
    _engine = None


def explain_scored_flow(features, engine: DetectionEngine) -> dict[str, Any]:
    """Top contributing features for a scored flow (ml/explain.py).

    Returns ``{"method": ..., "top_features": [...]}``. When no
    explanation can be computed (no model, unsupported model type, any
    error), returns an honest empty explanation — never invented
    features. Callers must not treat an empty ``top_features`` as "no
    feature mattered"; it means "no explanation available".
    """
    empty: dict[str, Any] = {
        "method": None,
        "top_features": [],
        "note": "no explanation available for this flow",
    }
    if engine is None or not engine.loaded:
        return dict(empty)
    if getattr(engine, "is_light", False):
        # Light engine: first-layer weight magnitude, computed in pure
        # stdlib — same method ml/explain.py uses for the sklearn MLP.
        try:
            explained = engine.explain(features, top_k=5)
            return {
                "method": explained.get("explanation_method"),
                "top_features": explained.get("top_features", []),
            }
        except Exception as exc:  # noqa: BLE001 - explanation must never fail scoring
            logger.warning("light explainability failed for a scored flow (%s)", exc)
            return dict(empty)
    if _explain_flow is None:
        return dict(empty)
    try:
        explained = _explain_flow(features, engine=engine, top_k=5)
        return {
            "method": explained.get("explanation_method"),
            "top_features": explained.get("top_features", []),
        }
    except Exception as exc:  # noqa: BLE001 - explanation must never fail scoring
        logger.warning("explainability failed for a scored flow (%s)", exc)
        return dict(empty)


def list_recent_flows(limit: int = 100) -> list[dict[str, Any]]:
    return list(_recent_flows)[-limit:]


def get_flow(flow_id: str) -> dict[str, Any] | None:
    return next((f for f in _recent_flows if f["flow_id"] == flow_id), None)


def list_alerts(limit: int = 100) -> list[dict[str, Any]]:
    return list(_alerts)[-limit:]


def get_alert(alert_id: str) -> dict[str, Any] | None:
    return next((a for a in _alerts if a["alert_id"] == alert_id), None)


def _persist_flow_db(
    record: dict[str, Any], features, db, flow_meta: dict | None
) -> int | None:
    """Persist one scored flow. Returns the DB id, or None on any failure.

    Any DB problem (unreachable DB, missing tables, bad session) is caught
    here: the caller keeps the in-memory record and the request still
    succeeds. A failed persist is a warning, never a failed verdict.
    """
    if db is None:
        return None
    try:
        from app.models.flow import Flow, Verdict
    except Exception as exc:  # noqa: BLE001 - any import failure skips DB persist
        logger.warning("DB persist skipped: Flow model unavailable (%s)", exc)
        return None
    try:
        meta = flow_meta or {}
        raw = None
        # Feature keys come from ml.preprocessing when the scientific
        # stack is present; in light mode (no numpy/sklearn) the
        # stdlib light engine reads the same canonical schema JSON.
        try:
            from ml.preprocessing import feature_keys
        except Exception:  # noqa: BLE001 - light runtimes have no ml.preprocessing
            from ml.inference.light_engine import feature_keys
        if isinstance(features, dict):
            raw = {k: float(features.get(k, 0.0)) for k in feature_keys()}
        elif isinstance(features, (list, tuple)):
            raw = {k: float(v) for k, v in zip(feature_keys(), features)}
        flow = Flow(
            captured_at=datetime.now(UTC),
            src_ip=str(meta.get("src_ip") or "0.0.0.0"),
            dst_ip=str(meta.get("dst_ip") or "0.0.0.0"),
            dst_port=int(meta.get("dst_port") or 0),
            predicted_class=str(record["predicted_class"]),
            confidence=float(record["confidence"]),
            verdict=Verdict(record["verdict"].lower()),
            raw_features=raw,
        )
        db.add(flow)
        db.commit()
        db.refresh(flow)
        return int(flow.id)
    except Exception as exc:  # noqa: BLE001 - a dead DB must never lose a verdict
        try:
            db.rollback()
        except Exception:  # noqa: BLE001, S110 - rollback is best-effort
            pass
        logger.warning(
            "DB persist of flow %s failed (%s); kept in memory only",
            record.get("flow_id"),
            exc,
        )
        return None


def _persist_alert_db(alert: dict[str, Any], db_flow_id: int | None, db) -> int | None:
    """Persist one alert linked to the persisted flow. None on any failure."""
    if db is None or db_flow_id is None:
        return None
    try:
        from app.models.alert import Alert, AlertStatus, Severity
    except Exception as exc:  # noqa: BLE001 - any import failure skips DB persist
        logger.warning("DB persist skipped: Alert model unavailable (%s)", exc)
        return None
    try:
        row = Alert(
            flow_id=db_flow_id,
            severity=Severity(str(alert["severity"]).lower()),
            status=AlertStatus.NEW,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return int(row.id)
    except Exception as exc:  # noqa: BLE001 - a dead DB must never lose a verdict
        try:
            db.rollback()
        except Exception:  # noqa: BLE001, S110 - rollback is best-effort
            pass
        logger.warning(
            "DB persist of alert %s failed (%s); kept in memory only",
            alert.get("alert_id"),
            exc,
        )
        return None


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
        "status": "new",  # matches app.models.alert.AlertStatus.NEW
        "created_at": datetime.now(UTC).isoformat(),
        "model_version": result.get("model_version"),
        "data_source": result.get("data_source"),
    }
    _alerts.append(alert)
    if len(_alerts) > MAX_ALERTS:
        _alerts.pop(0)
    logger.warning(
        "alert %s: %s (confidence %.2f) on flow %s",
        alert["alert_id"],
        predicted,
        confidence,
        flow_id,
    )
    return alert


def score_flow(
    features: list[float] | dict[str, float],
    flow_id: str | None = None,
    source: str = "api",
    db=None,
    flow_meta: dict | None = None,
) -> dict[str, Any]:
    """Score one 78-feature flow row and return the verdict.

    ``db`` is an optional SQLAlchemy session: when supplied, the scored
    flow (and any alert) is persisted; any DB failure is caught inside the
    persist helpers and the verdict is still returned from the in-memory
    record. Pass ``db=None`` for a pure in-memory score.

    Raises:
        ModelNotAvailableError: no trained model exists (HTTP 503 upstream).
        ValueError: the feature row is malformed (HTTP 422 upstream).
    """
    engine = get_engine()
    try:
        result = engine.score(features)
    except _NOT_LOADED_EXCEPTIONS as exc:
        raise ModelNotAvailableError(str(exc)) from exc
    flow_id = flow_id or str(uuid.uuid4())
    meta = flow_meta or {}
    record = {
        "flow_id": flow_id,
        "scored_at": datetime.now(UTC).isoformat(),
        "source": source,
        "predicted_class": result["predicted_class"],
        "confidence": result["confidence"],
        "probabilities": result["probabilities"],
        "verdict": result["verdict"],
        "model": result["model"],
        "backend": result["backend"],
        "model_version": result["model_version"],
        "data_source": result["data_source"],
        "src_ip": meta.get("src_ip"),
        "dst_ip": meta.get("dst_ip"),
        "dst_port": meta.get("dst_port"),
        "protocol": meta.get("protocol"),
        "explanation": explain_scored_flow(features, engine),
    }
    _recent_flows.append(record)
    db_flow_id = _persist_flow_db(record, features, db, flow_meta)
    alert = maybe_create_alert(result, flow_id)
    db_alert_id = _persist_alert_db(alert, db_flow_id, db) if alert else None
    if alert is not None:
        alert["db_alert_id"] = db_alert_id
    return {
        **record,
        "alert": alert,
        "persisted": db_flow_id is not None,
        "db_flow_id": db_flow_id,
    }
