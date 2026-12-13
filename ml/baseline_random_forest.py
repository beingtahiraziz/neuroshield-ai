"""Random Forest baseline for comparison — Phase 5.

Same 80/20 stratified split and scaler as the DNN (``train.py``), so the
two models are compared on identical data. Metrics are measured on the
held-out split and labelled with the data source (``synthetic`` by default).
"""
from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split

from .model_utils import (
    DEFAULT_CSV,
    MODELS_DIR,
    RF_METRICS,
    compute_metrics,
    save_metrics,
    update_registry,
)
from .preprocessing import CLASSES, FeaturePreprocessor, load_csv
from .train import RANDOM_STATE, TEST_SIZE, VERSION

logger = logging.getLogger(__name__)

N_ESTIMATORS = 200


def train_baseline(csv_path: Path = DEFAULT_CSV, out_dir: Path = MODELS_DIR,
                   version: str = VERSION, n_estimators: int = N_ESTIMATORS) -> dict:
    """Train the RandomForest baseline, save it, return measured metrics."""
    data_source = "synthetic" if "synthetic" in csv_path.name.lower() else "cicids2017 (unverified)"
    logger.info("training RandomForest baseline on %s (data_source=%s)", csv_path, data_source)

    X, y = load_csv(csv_path)
    X_train, X_test, y_train, y_test = train_test_split(
        X.to_numpy(), y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y)

    pre = FeaturePreprocessor()
    X_train_s = pre.fit_transform(X_train)
    X_test_s = pre.transform(X_test)
    pre.save(out_dir / "scaler.joblib")

    model = RandomForestClassifier(n_estimators=n_estimators, n_jobs=-1,
                                   random_state=RANDOM_STATE)
    model.fit(X_train_s, y_train)
    artefact = out_dir / "neuroshield_rf.pkl"
    joblib.dump(model, artefact)

    y_pred = model.predict(X_test_s)
    metrics = compute_metrics(y_test, y_pred, CLASSES)
    metrics.update({
        "model": "random_forest",
        "version": version,
        "backend": "sklearn",
        "data_source": data_source,
        "train_csv": str(csv_path),
        "n_estimators": n_estimators,
        "artefact": artefact.name,
    })
    save_metrics(out_dir / "rf_metrics.json", metrics)
    update_registry("neuroshield_rf", version, "sklearn", artefact, metrics, data_source)
    logger.info("RF test accuracy (measured, %s): %s", data_source, metrics["accuracy"])
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=DEFAULT_CSV)
    parser.add_argument("--out-dir", type=Path, default=MODELS_DIR)
    parser.add_argument("--n-estimators", type=int, default=N_ESTIMATORS)
    parser.add_argument("--version", default=VERSION)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    metrics = train_baseline(csv_path=args.csv, out_dir=args.out_dir,
                             version=args.version, n_estimators=args.n_estimators)
    print(json.dumps({k: v for k, v in metrics.items() if k != "classification_report"},
                     indent=2))


if __name__ == "__main__":
    main()
