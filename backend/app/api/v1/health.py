"""Health reporting — expanded in Phase 5 integration.

Both ``GET /health`` (root) and ``GET /api/v1/health`` return the same
honest status document:

* ``db`` — a real ``SELECT 1`` against the configured engine. The URL
  scheme (``sqlite`` / ``postgresql``) is reported; credentials never are.
* ``model`` — whether trained artefacts exist on disk (DNN ``.pkl`` /
  ``.keras`` + scaler), plus backend / version / data_source read from
  ``ml/models/registry.json`` when present. The model is NOT loaded by a
  health check — loading is expensive and health must stay cheap — so
  ``loaded`` here means "artefacts present and loadable", and
  ``model_loaded_in_process`` reports whether the detection service has
  already loaded an engine in this process.
* ``sandbox`` — whether a ``docker`` binary is on PATH. In this VM it is
  not, so ``docker_available`` is honestly ``false`` and ``running`` is
  ``false``; nothing is claimed to be running. When Docker exists, the
  real ``docker compose ps`` status is reported.
* ``uptime_seconds`` — seconds since this process started.
"""

from __future__ import annotations

import json
import logging
import shutil
import time
from pathlib import Path

from fastapi import APIRouter

logger = logging.getLogger(__name__)

_STARTED_AT = time.monotonic()
# health.py lives at backend/app/api/v1/ — four levels below the repo root.
_REPO_ROOT = Path(__file__).resolve().parents[4]
_MODELS_DIR = _REPO_ROOT / "ml" / "models"

router = APIRouter(tags=["health"])


def _db_status() -> dict:
    try:
        from sqlalchemy import text

        from app.db.session import engine, resolve_database_url

        url = resolve_database_url()
        scheme = url.split("://", 1)[0].split("+", 1)[0]
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ok", "scheme": scheme}
    except Exception as exc:  # noqa: BLE001 - health must never raise
        return {"status": "error", "scheme": "unknown", "error": str(exc)[:200]}


def _model_status() -> dict:
    dnn_pkl = _MODELS_DIR / "neuroshield_dnn.pkl"
    dnn_keras = _MODELS_DIR / "neuroshield_dnn.keras"
    dnn_light = _MODELS_DIR / "neuroshield_dnn_weights.json"
    rf_pkl = _MODELS_DIR / "neuroshield_rf.pkl"
    scaler = _MODELS_DIR / "scaler.joblib"
    artefacts = [
        p.name for p in (dnn_pkl, dnn_keras, dnn_light, rf_pkl, scaler) if p.exists()
    ]
    registry = _MODELS_DIR / "registry.json"
    backend = version = data_source = None
    if registry.exists():
        try:
            reg = json.loads(registry.read_text(encoding="utf-8"))
            dnn = next(
                (
                    m
                    for m in reg.get("models", [])
                    if m.get("name") == "neuroshield_dnn"
                ),
                None,
            )
            if dnn:
                backend = dnn.get("backend")
                version = dnn.get("version")
                data_source = dnn.get("data_source")
        except (
            Exception  # noqa: BLE001 - broken registry is reported, not fatal
        ) as exc:
            logger.warning(
                "model registry unreadable (%s); reporting unknown backend", exc
            )
    loaded_in_process = False
    active_engine = None
    try:
        from app.services import detection_service

        engine = detection_service._engine
        loaded_in_process = engine is not None and engine.loaded
        if loaded_in_process:
            # Which engine is actually answering scores in this process
            # ("sklearn", "tensorflow" or "light"). The registry "backend"
            # above only says how the artefact was trained.
            active_engine = getattr(engine, "backend", None)
    except Exception:  # noqa: BLE001 - health must never raise
        loaded_in_process = False
    return {
        "artefacts_present": bool(
            dnn_pkl.exists() or dnn_keras.exists() or dnn_light.exists()
        )
        and (scaler.exists() or dnn_light.exists()),
        "artefacts": artefacts,
        "backend": backend,
        "version": version,
        "data_source": data_source,
        "loaded_in_process": loaded_in_process,
        "active_engine": active_engine,
    }


def _sandbox_status() -> dict:
    docker_available = shutil.which("docker") is not None
    if not docker_available:
        return {
            "docker_available": False,
            "running": False,
            "note": "Docker is not installed on this host; the sandbox cannot run here.",
        }
    try:
        from app.services import sandbox_service

        status = sandbox_service.get_status()
        return {"docker_available": True, **status}
    except Exception as exc:  # noqa: BLE001 - health must never raise
        return {"docker_available": True, "running": False, "error": str(exc)[:200]}


def get_health_status() -> dict:
    """Build the full health document (shared by both health routes)."""
    return {
        "status": "ok",
        "service": "neuroshield-ai",
        "uptime_seconds": round(time.monotonic() - _STARTED_AT, 1),
        "db": _db_status(),
        "model": _model_status(),
        "sandbox": _sandbox_status(),
    }


@router.get("/health")
def health() -> dict:
    return get_health_status()
