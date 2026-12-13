"""DNN training entry point — Phase 5.

Architecture (per the FYP plan): 78 -> 256 -> 128 -> 64 -> 5, ReLU,
BatchNorm, Dropout 0.2-0.3, Adam 0.001, batch 256, max 25 epochs, early
stopping, 80/20 stratified split.

Backend: TensorFlow/Keras when importable, otherwise an sklearn
``MLPClassifier`` with the same layer sizes (256, 128, 64). The backend
actually used is detected at runtime and recorded in the metrics file —
never assumed, never faked.

Data: by default the SYNTHETIC fixture (``ml/data/synthetic_flows.csv``).
Pass ``--csv`` to train on real CICIDS2017 output instead; the metrics
file records ``data_source`` so synthetic results can never be mistaken
for real ones.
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
    DNN_MODEL_KERAS,
    DNN_MODEL_PKL,
    MODELS_DIR,
    SCALER_PATH,
    compute_metrics,
    detect_backend,
    save_metrics,
    update_registry,
)
from .preprocessing import CLASSES, FeaturePreprocessor, load_csv

logger = logging.getLogger(__name__)

TEST_SIZE = 0.2
RANDOM_STATE = 42
EPOCHS = 25
BATCH_SIZE = 256
VERSION = "v0.1.0-synthetic"


def build_keras_model(input_dim: int = 78, n_classes: int = 5):
    """78 -> 256 -> 128 -> 64 -> 5 Keras DNN."""
    import tensorflow as tf

    model = tf.keras.Sequential([
        tf.keras.layers.Input(shape=(input_dim,)),
        tf.keras.layers.Dense(256, activation="relu"),
        tf.keras.layers.BatchNormalization(),
        tf.keras.layers.Dropout(0.3),
        tf.keras.layers.Dense(128, activation="relu"),
        tf.keras.layers.BatchNormalization(),
        tf.keras.layers.Dropout(0.2),
        tf.keras.layers.Dense(64, activation="relu"),
        tf.keras.layers.Dropout(0.2),
        tf.keras.layers.Dense(n_classes, activation="softmax"),
    ])
    model.compile(optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
                  loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    return model


def build_sklearn_mlp():
    """Same layer sizes as the Keras DNN, as an sklearn MLPClassifier."""
    from sklearn.neural_network import MLPClassifier

    return MLPClassifier(hidden_layer_sizes=(256, 128, 64), activation="relu",
                         solver="adam", alpha=0.0001, batch_size=64,
                         learning_rate_init=0.001, max_iter=300,
                         early_stopping=True, validation_fraction=0.1,
                         n_iter_no_change=20, random_state=RANDOM_STATE)


def _data_source(csv_path: Path) -> str:
    name = csv_path.name.lower()
    if "synthetic" in name:
        return "synthetic"
    return "cicids2017 (unverified — confirm provenance before citing)"


def train(csv_path: Path = DEFAULT_CSV, backend: str | None = None,
          out_dir: Path = MODELS_DIR, version: str = VERSION) -> dict:
    """Train the DNN, save artefacts, return the measured metrics dict."""
    backend = backend or detect_backend()
    data_source = _data_source(csv_path)
    logger.info("training DNN on %s (data_source=%s, backend=%s)",
                csv_path, data_source, backend)

    X, y = load_csv(csv_path)
    X_train, X_test, y_train, y_test = train_test_split(
        X.to_numpy(), y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y)
    logger.info("split: %d train / %d test", len(X_train), len(X_test))

    pre = FeaturePreprocessor()
    X_train_s = pre.fit_transform(X_train)
    X_test_s = pre.transform(X_test)
    scaler_path = pre.save(out_dir / "scaler.joblib")

    if backend == "tensorflow":
        import tensorflow as tf

        model = build_keras_model()
        early = tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=5,
                                                 restore_best_weights=True)
        history = model.fit(X_train_s, y_train, epochs=EPOCHS, batch_size=BATCH_SIZE,
                            validation_split=0.1, callbacks=[early], verbose=0)
        artefact = out_dir / "neuroshield_dnn.keras"
        model.save(artefact)
        y_proba = model.predict(X_test_s, verbose=0)
        y_pred = np.argmax(y_proba, axis=1)
        epochs_run = len(history.history["loss"])
    else:
        import joblib

        model = build_sklearn_mlp()
        model.fit(X_train_s, y_train)
        artefact = out_dir / "neuroshield_dnn.pkl"
        joblib.dump(model, artefact)
        y_proba = model.predict_proba(X_test_s)
        y_pred = np.argmax(y_proba, axis=1)
        epochs_run = int(getattr(model, "n_iter_", 0))

    metrics = compute_metrics(y_test, y_pred, CLASSES)
    metrics.update({
        "model": "dnn",
        "version": version,
        "backend": backend,
        "data_source": data_source,
        "train_csv": str(csv_path),
        "epochs_run": epochs_run,
        "scaler": scaler_path.name,
        "artefact": artefact.name,
    })
    save_metrics(out_dir / "dnn_metrics.json", metrics)
    update_registry("neuroshield_dnn", version, backend, artefact, metrics, data_source)
    logger.info("DNN test accuracy (measured, %s): %s", data_source, metrics["accuracy"])
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=DEFAULT_CSV)
    parser.add_argument("--backend", choices=["tensorflow", "sklearn"], default=None,
                        help="default: auto-detect (tensorflow if importable)")
    parser.add_argument("--out-dir", type=Path, default=MODELS_DIR)
    parser.add_argument("--version", default=VERSION)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    metrics = train(csv_path=args.csv, backend=args.backend,
                    out_dir=args.out_dir, version=args.version)
    print(json.dumps({k: v for k, v in metrics.items() if k != "classification_report"},
                     indent=2))


if __name__ == "__main__":
    main()
