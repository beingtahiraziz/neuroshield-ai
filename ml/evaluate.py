"""Held-out evaluation — Phase 5.

Reproduces the exact 80/20 stratified split used by ``train.py``
(same seed) and scores the saved model on the held-out 20%. Reports only
metrics actually measured on that split, and labels them with the
``data_source`` of the CSV (``synthetic`` by default).

Usage:
    python -m ml.evaluate                      # DNN on synthetic test split
    python -m ml.evaluate --model rf           # RandomForest baseline
    python -m ml.evaluate --csv path/to/cicids2017.csv
"""
from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path

import numpy as np
from sklearn.model_selection import train_test_split

from .model_utils import (
    DEFAULT_CSV,
    DNN_METRICS,
    MODELS_DIR,
    RF_METRICS,
    compute_metrics,
    load_metrics,
    save_metrics,
)
from .preprocessing import CLASSES, FeaturePreprocessor, load_csv
from .train import RANDOM_STATE, TEST_SIZE

logger = logging.getLogger(__name__)


def evaluate(csv_path: Path = DEFAULT_CSV, model: str = "dnn",
             out_path: Path | None = None, model_dir: Path = MODELS_DIR) -> dict:
    """Evaluate the saved model on the held-out split of ``csv_path``."""
    from .inference.engine import DetectionEngine

    X, y = load_csv(csv_path)
    _, X_test, _, y_test = train_test_split(
        X.to_numpy(), y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y)

    engine = DetectionEngine(model_dir=model_dir)
    engine.load(model=model)
    proba = np.array([engine.score(row)["probabilities_list"] for row in X_test])
    y_pred = np.argmax(proba, axis=1)

    metrics = compute_metrics(y_test, y_pred, CLASSES)
    metrics.update({
        "model": model,
        "backend": engine.backend,
        "model_version": engine.version,
        "data_source": "synthetic" if "synthetic" in csv_path.name.lower() else "cicids2017 (unverified)",
        "eval_csv": str(csv_path),
        "n_test": int(len(y_test)),
    })
    if out_path is not None:
        save_metrics(out_path, metrics)
    logger.info("evaluation (%s, %s): accuracy=%s", model, metrics["data_source"],
                metrics["accuracy"])
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=DEFAULT_CSV)
    parser.add_argument("--model", choices=["dnn", "rf"], default="dnn")
    parser.add_argument("--model-dir", type=Path, default=MODELS_DIR)
    parser.add_argument("--out", type=Path, default=None,
                        help="optional path to write the metrics JSON")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    metrics = evaluate(csv_path=args.csv, model=args.model, out_path=args.out,
                       model_dir=args.model_dir)
    print(metrics["classification_report"])
    print(json.dumps({k: v for k, v in metrics.items() if k != "classification_report"},
                     indent=2))


if __name__ == "__main__":
    main()
