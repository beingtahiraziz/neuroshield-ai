"""Per-flow explainability (top contributing features) — Phase 5.

Method (honest, model-grounded, no invented attributions):
* DNN / sklearn MLP: contribution of feature ``j`` to the predicted class is
  approximated as ``|scaled_x[j]| * sum_h |W1[j, h]|`` — the magnitude of
  the first-layer weights fanning out of that input. It answers "which
  inputs does this network listen to most for this flow", not a causal
  claim.
* RandomForest: ``|scaled_x[j]| * feature_importances_[j]``.
* The returned list is ranked by that score and always labelled with the
  method used, so a reader can see exactly what the numbers mean.

If no model is loaded, :func:`explain_flow` raises — it never invents an
explanation for a verdict that was never computed.
"""
from __future__ import annotations

import logging

import numpy as np

from .inference.engine import DetectionEngine, ModelNotLoadedError
from .preprocessing import CLASSES, feature_keys, feature_names

logger = logging.getLogger(__name__)


def _first_layer_weights(engine: DetectionEngine) -> tuple[np.ndarray, str]:
    """Return (per-feature weight magnitude, method label)."""
    if engine.backend == "tensorflow":
        weights = engine.model.layers[0].get_weights()[0]  # (78, hidden)
        return np.abs(weights).sum(axis=1), "first-layer weight magnitude (Keras DNN)"
    model = engine.model
    if hasattr(model, "coefs_"):  # sklearn MLPClassifier
        weights = model.coefs_[0]  # (78, hidden)
        return np.abs(weights).sum(axis=1), "first-layer weight magnitude (sklearn MLP)"
    if hasattr(model, "feature_importances_"):  # RandomForest
        return np.asarray(model.feature_importances_, dtype=float), \
            "feature importance (RandomForest)"
    raise RuntimeError(f"cannot explain model of type {type(model).__name__}")


def explain_flow(flow, engine: DetectionEngine | None = None,
                 top_k: int = 5) -> dict:
    """Explain one scored flow.

    ``flow`` is a 78-float list/array or a dict of schema keys (same input
    as :meth:`DetectionEngine.score`). Returns the scored verdict plus the
    top-``k`` contributing features.
    """
    if engine is None or not engine.loaded:
        raise ModelNotLoadedError(
            "explain_flow needs a loaded DetectionEngine — no explanation is "
            "produced without a real model and a real score.")
    result = engine.score(flow)
    row = engine._prepare(flow)
    scaled = engine.preprocessor.transform(row)[0]
    magnitudes, method = _first_layer_weights(engine)
    contributions = np.abs(scaled) * magnitudes
    keys = feature_keys()
    names = feature_names()
    order = np.argsort(contributions)[::-1][:top_k]
    total = float(contributions.sum()) or 1.0
    top = [{
        "key": keys[int(i)],
        "name": names[int(i)],
        "raw_value": round(float(row[0][int(i)]), 4),
        "scaled_value": round(float(scaled[int(i)]), 4),
        "contribution": round(float(contributions[int(i)]), 4),
        "share": round(float(contributions[int(i)]) / total, 4),
    } for i in order]
    return {
        **result,
        "explanation_method": method,
        "top_features": top,
    }
