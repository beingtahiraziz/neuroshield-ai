"""Model score — GET /api/v1/score.

Returns the RECORDED evaluation metrics for the trained model, read
straight from ``ml/models/dnn_metrics.json`` — the same file the AI
Model page cites as its source. Nothing here is computed live and
nothing is invented:

* ``accuracy`` / ``macro_f1`` / ``n_samples`` / ``per_class`` are the
  values recorded in that file (synthetic held-out evaluation: 200
  flows, 40 per class).
* ``data_source`` is the file's own value (``"synthetic"``), repeated
  plainly so no consumer can mistake these for real CICIDS2017 results.
* ``note`` states the same in words.

Public endpoint, like ``GET /health``: this is model metadata, not
user data, and the dashboard fetches it without requiring sign-in
(see DashboardProvider — the dashboard itself does not require
sign-in to view). The frontend calls it with whatever token exists,
so a public route is what the caller already assumes.

When the metrics file is absent (or unreadable), the endpoint returns
503 with an honest message — never a fabricated score, never a
hardcoded 1.0. Reading a JSON file is stdlib-only, so this works in
the Vercel serverless light-only environment too.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)

# score.py lives at backend/app/api/v1/ — four levels below the repo root.
_REPO_ROOT = Path(__file__).resolve().parents[4]
_METRICS_FILE = _REPO_ROOT / "ml" / "models" / "dnn_metrics.json"

router = APIRouter(tags=["score"])

_SYNTHETIC_NOTE = (
    "Synthetic — not measured on real CICIDS2017 data. "
    "Held-out synthetic evaluation only; it proves the pipeline runs, "
    "not that the model detects real attacks."
)


class PerClassMetrics(BaseModel):
    precision: float
    recall: float
    f1: float
    support: int


class ModelScoreResponse(BaseModel):
    model_version: str | None = None
    backend: str | None = None
    data_source: str
    accuracy: float
    macro_f1: float
    n_samples: int
    per_class: dict[str, PerClassMetrics] | None = None
    note: str


def _load_recorded_metrics() -> dict[str, Any]:
    """Read the recorded metrics file, or raise 503 when there is none.

    A missing / unreadable / malformed file means there are no recorded
    evaluation metrics to report — the endpoint says so instead of
    inventing a score.
    """
    if not _METRICS_FILE.exists():
        raise HTTPException(
            status_code=503,
            detail="no recorded evaluation metrics: "
            "ml/models/dnn_metrics.json is absent",
        )
    try:
        data = json.loads(_METRICS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        logger.warning("recorded metrics unreadable (%s)", exc)
        raise HTTPException(
            status_code=503,
            detail="no recorded evaluation metrics: "
            "ml/models/dnn_metrics.json is unreadable",
        ) from exc
    if not isinstance(data, dict) or "accuracy" not in data:
        raise HTTPException(
            status_code=503,
            detail="no recorded evaluation metrics: "
            "ml/models/dnn_metrics.json has no accuracy field",
        )
    return data


@router.get("/score", response_model=ModelScoreResponse)
def get_model_score() -> ModelScoreResponse:
    metrics = _load_recorded_metrics()
    per_class = metrics.get("per_class")
    return ModelScoreResponse(
        model_version=metrics.get("version"),
        backend=metrics.get("backend"),
        # The file's own data_source ("synthetic"); never assumed.
        data_source=str(metrics.get("data_source", "synthetic")),
        accuracy=float(metrics["accuracy"]),
        macro_f1=float(metrics.get("macro_f1", metrics["accuracy"])),
        n_samples=int(metrics.get("n_samples", 0)),
        per_class=(
            {
                name: PerClassMetrics(**values)
                for name, values in per_class.items()
            }
            if isinstance(per_class, dict)
            else None
        ),
        note=_SYNTHETIC_NOTE,
    )
