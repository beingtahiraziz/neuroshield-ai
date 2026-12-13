"""Shared ML helpers: backend detection, metrics, artefact paths.

Backend policy (honest fallback):
* If TensorFlow imports, the DNN is a Keras model (``.keras``).
* Otherwise the DNN is an sklearn ``MLPClassifier`` (``.pkl``).
* Which backend was actually used is recorded in every metrics file and
  in the model registry — never claimed, always detected at runtime.
"""
from __future__ import annotations

import hashlib
import json
import logging
import warnings
from pathlib import Path

import numpy as np
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    precision_recall_fscore_support,
)

logger = logging.getLogger(__name__)

ML_DIR = Path(__file__).parent
MODELS_DIR = ML_DIR / "models"
DEFAULT_CSV = ML_DIR / "data" / "synthetic_flows.csv"

DNN_MODEL_KERAS = MODELS_DIR / "neuroshield_dnn.keras"
DNN_MODEL_PKL = MODELS_DIR / "neuroshield_dnn.pkl"
RF_MODEL_PKL = MODELS_DIR / "neuroshield_rf.pkl"
SCALER_PATH = MODELS_DIR / "scaler.joblib"
DNN_METRICS = MODELS_DIR / "dnn_metrics.json"
RF_METRICS = MODELS_DIR / "rf_metrics.json"
REGISTRY_PATH = MODELS_DIR / "registry.json"


def detect_backend() -> str:
    """Return 'tensorflow' if TF imports, else 'sklearn'. Logs the outcome."""
    try:
        import tensorflow
        logger.info("ML backend: tensorflow %s", tensorflow.__version__)
        return "tensorflow"
    except Exception as exc:  # noqa: BLE001 - any import failure means fallback
        logger.warning("TensorFlow unavailable (%s); using sklearn MLP fallback", exc)
        return "sklearn"


def file_sha256(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray,
                    classes: list[str]) -> dict:
    """Metrics actually measured on the supplied split. No invented numbers."""
    y_true = np.asarray(y_true)
    y_pred = np.asarray(y_pred)
    precision, recall, f1, support = precision_recall_fscore_support(
        y_true, y_pred, labels=list(range(len(classes))), average=None,
        zero_division=0
    )
    per_class = {
        cls: {
            "precision": round(float(p), 4),
            "recall": round(float(r), 4),
            "f1": round(float(f), 4),
            "support": int(s),
        }
        for cls, p, r, f, s in zip(classes, precision, recall, f1, support)
    }
    with warnings.catch_warnings():
        # sklearn 1.10 emits a FutureWarning about the `average` default
        # inside classification_report; our call passes explicit labels.
        warnings.simplefilter("ignore", FutureWarning)
        report = classification_report(
            y_true, y_pred, target_names=classes, zero_division=0)
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "per_class": per_class,
        "macro_precision": round(float(precision.mean()), 4),
        "macro_recall": round(float(recall.mean()), 4),
        "macro_f1": round(float(f1.mean()), 4),
        "confusion_matrix": confusion_matrix(
            y_true, y_pred, labels=list(range(len(classes)))).tolist(),
        "confusion_matrix_labels": classes,
        "n_samples": len(y_true),
        "classification_report": report,
    }


def save_metrics(path: Path, metrics: dict) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    logger.info("wrote metrics to %s", path)
    return path


def load_metrics(path: Path) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def update_registry(model_name: str, version: str, backend: str,
                    artefact: Path, metrics: dict, data_source: str) -> dict:
    """Append/replace one entry in models/registry.json with measured data only."""
    registry = {"models": [], "note": ""}
    if REGISTRY_PATH.exists():
        registry = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    entry = {
        "name": model_name,
        "version": version,
        "backend": backend,
        "artefact": artefact.name,
        "sha256": file_sha256(artefact),
        "data_source": data_source,
        "metrics": {k: v for k, v in metrics.items() if k != "classification_report"},
        "note": ("Metrics measured on the labelled data_source only. "
                 "Synthetic metrics are NOT CICIDS2017 results."),
    }
    registry["models"] = [m for m in registry.get("models", []) if m.get("name") != model_name]
    registry["models"].append(entry)
    registry["note"] = ("Measured metrics only. No model binaries are committed. "
                        "The report's 99.23% / 0.992 claim is a claim to reproduce "
                        "on CICIDS2017, not a result recorded here.")
    REGISTRY_PATH.write_text(json.dumps(registry, indent=2), encoding="utf-8")
    return entry
