"""Real-time inference engine — Phase 5.

Loads the saved model + scaler and scores 78-feature rows in canonical
schema order. Never returns a fake verdict: if no trained artefacts exist,
:meth:`DetectionEngine.load` raises ``FileNotFoundError`` and
:meth:`DetectionEngine.score` raises ``RuntimeError`` — the detection
service turns that into HTTP 503.

The engine is backend-agnostic: it loads whichever artefact training
produced (``.keras`` for TensorFlow, ``.pkl`` for the sklearn MLP /
RandomForest) and reports the backend actually in use.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

import joblib
import numpy as np

from ..model_utils import (
    DNN_METRICS,
    DNN_MODEL_KERAS,
    DNN_MODEL_PKL,
    MODELS_DIR,
    RF_METRICS,
    RF_MODEL_PKL,
    SCALER_PATH,
)
from ..preprocessing import (
    CLASSES,
    FeaturePreprocessor,
    binary_verdict,
    feature_keys,
)

logger = logging.getLogger(__name__)


class ModelNotLoadedError(RuntimeError):
    """Raised when scoring is attempted without trained artefacts."""


class DetectionEngine:
    """Loads model + scaler once; scores 78-feature rows."""

    def __init__(self, model_dir: Path | str = MODELS_DIR) -> None:
        self.model_dir = Path(model_dir)
        self.model = None
        self.preprocessor: FeaturePreprocessor | None = None
        self.backend: str | None = None
        self.model_name: str | None = None
        self.version: str | None = None
        self.data_source: str | None = None
        self._loaded = False

    @property
    def loaded(self) -> bool:
        return self._loaded

    def _artefact_paths(self, model: str) -> tuple[Path, Path]:
        if model == "rf":
            candidates = [self.model_dir / "neuroshield_rf.pkl"]
            metrics_path = self.model_dir / "rf_metrics.json"
        else:
            candidates = [self.model_dir / "neuroshield_dnn.keras",
                          self.model_dir / "neuroshield_dnn.pkl"]
            metrics_path = self.model_dir / "dnn_metrics.json"
        for cand in candidates:
            if cand.exists():
                return cand, metrics_path
        raise FileNotFoundError(
            f"no trained '{model}' model found in {self.model_dir} "
            f"(looked for {[c.name for c in candidates]}). "
            "Run `python -m ml.train` (and `python -m ml.baseline_random_forest` "
            "for the RF model) first. No verdict can be produced without a model.")

    def load(self, model: str = "dnn") -> "DetectionEngine":
        """Load model + scaler. Raises FileNotFoundError if artefacts are missing."""
        artefact, metrics_path = self._artefact_paths(model)
        scaler_path = self.model_dir / "scaler.joblib"
        if not scaler_path.exists():
            raise FileNotFoundError(
                f"scaler not found at {scaler_path}; train a model first.")
        self.preprocessor = FeaturePreprocessor.load(scaler_path)
        if artefact.suffix == ".keras":
            import tensorflow as tf

            self.model = tf.keras.models.load_model(artefact)
            self.backend = "tensorflow"
        else:
            self.model = joblib.load(artefact)
            self.backend = "sklearn"
        self.model_name = model
        if metrics_path.exists():
            meta = json.loads(metrics_path.read_text(encoding="utf-8"))
            self.version = str(meta.get("version", "unknown"))
            self.data_source = str(meta.get("data_source", "unknown"))
        else:
            self.version = "unknown"
            self.data_source = "unknown"
        self._loaded = True
        logger.info("loaded %s model %s (backend=%s, version=%s, data_source=%s)",
                    model, artefact.name, self.backend, self.version, self.data_source)
        return self

    def ensure_loaded(self, model: str = "dnn") -> "DetectionEngine":
        if not self._loaded:
            self.load(model=model)
        return self

    def _prepare(self, features) -> np.ndarray:
        """Accept a 78-float list/array, a dict of schema keys, or a 1-row frame."""
        if isinstance(features, dict):
            keys = feature_keys()
            missing = [k for k in keys if k not in features]
            if missing:
                raise ValueError(f"missing feature(s): {missing[:5]}{'...' if len(missing) > 5 else ''}")
            arr = np.array([float(features[k]) for k in keys], dtype=float)
        else:
            arr = np.asarray(features, dtype=float)
            if arr.ndim == 2 and arr.shape[0] == 1:
                arr = arr[0]
            if arr.ndim != 1 or arr.shape[0] != 78:
                raise ValueError(f"expected 78 features, got shape {arr.shape}")
        arr = np.where(np.isinf(arr), 1e9, arr)
        arr = np.where(np.isnan(arr), 0.0, arr)
        return arr.reshape(1, -1)

    def _probabilities(self, X_scaled: np.ndarray) -> np.ndarray:
        if self.backend == "tensorflow":
            proba = self.model.predict(X_scaled, verbose=0)
        else:
            proba = self.model.predict_proba(X_scaled)
        proba = np.asarray(proba, dtype=float)
        if proba.shape[1] != len(CLASSES):
            raise RuntimeError(
                f"model returned {proba.shape[1]} class probabilities, expected {len(CLASSES)}")
        return proba[0]

    def score(self, features) -> dict:
        """Score one 78-feature row.

        Returns ``predicted_class``, ``confidence`` (float in [0, 1]),
        ``probabilities`` (per-class dict), ``probabilities_list`` (schema
        order), ``verdict`` (``BENIGN`` / ``ATTACK``), plus ``model``,
        ``backend``, ``model_version`` and ``data_source`` so callers can
        label results honestly (e.g. synthetic-trained models).
        """
        if not self._loaded or self.preprocessor is None or self.model is None:
            raise ModelNotLoadedError(
                "no model loaded — call load() first. No verdict is produced "
                "without a trained model.")
        row = self._prepare(features)
        scaled = self.preprocessor.transform(row)
        proba = self._probabilities(scaled)
        idx = int(np.argmax(proba))
        predicted = CLASSES[idx]
        return {
            "predicted_class": predicted,
            "confidence": round(float(proba[idx]), 4),
            "probabilities": {cls: round(float(p), 4) for cls, p in zip(CLASSES, proba)},
            "probabilities_list": [round(float(p), 4) for p in proba],
            "verdict": binary_verdict(predicted),
            "model": self.model_name,
            "backend": self.backend,
            "model_version": self.version,
            "data_source": self.data_source,
        }
