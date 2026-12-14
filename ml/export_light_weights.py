"""Export the trained sklearn MLP + StandardScaler to plain JSON.

The backend must soon run as Vercel serverless functions, where
numpy / scipy / scikit-learn / pandas cannot be installed (250 MB
function limit). The light inference engine
(:mod:`ml.inference.light_engine`) is pure stdlib and reads ONLY the
JSON this script writes — no pickle, no joblib, no numpy at runtime.

Run (from the repo root, with the project's venv)::

    python -m ml.export_light_weights

or::

    python ml/export_light_weights.py

Output: ``ml/models/neuroshield_dnn_weights.json`` — a TRACKED file
(``*.json`` is not gitignored, unlike ``*.pkl`` / ``*.joblib``), so the
serverless deployment ships the weights without the pickle.

Re-run this script every time the model is retrained. The script
prints the source artefact's sha256 so a stale export is easy to spot.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
MODELS_DIR = REPO_ROOT / "ml" / "models"

DEFAULT_OUT = MODELS_DIR / "neuroshield_dnn_weights.json"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def export(
    model_path: Path = MODELS_DIR / "neuroshield_dnn.pkl",
    scaler_path: Path = MODELS_DIR / "scaler.joblib",
    metrics_path: Path = MODELS_DIR / "dnn_metrics.json",
    out_path: Path = DEFAULT_OUT,
) -> Path:
    """Load the sklearn artefacts and write the light-weights JSON."""
    import joblib
    import numpy as np

    if not model_path.exists():
        raise FileNotFoundError(f"model not found: {model_path} — train first")
    if not scaler_path.exists():
        raise FileNotFoundError(f"scaler not found: {scaler_path} — train first")

    model = joblib.load(model_path)
    if not hasattr(model, "coefs_") or not hasattr(model, "intercepts_"):
        raise ValueError(
            f"{model_path} is a {type(model).__name__}, not an MLPClassifier "
            "— the light engine only supports MLP weights"
        )
    payload = joblib.load(scaler_path)
    scaler = payload["scaler"]
    mean = np.asarray(scaler.mean_, dtype=float)
    scale = np.asarray(scaler.scale_, dtype=float)
    if len(mean) != 78 or len(scale) != 78:
        raise ValueError(f"scaler has {len(mean)} features, expected 78 — wrong scaler")
    if not np.all(np.isfinite(mean)) or not np.all(np.isfinite(scale)):
        raise ValueError("scaler mean/scale contain non-finite values")
    if np.any(scale == 0):
        raise ValueError("scaler scale contains a zero — cannot invert")

    version = "unknown"
    data_source = "unknown"
    if metrics_path.exists():
        meta = json.loads(metrics_path.read_text(encoding="utf-8"))
        version = str(meta.get("version", "unknown"))
        data_source = str(meta.get("data_source", "unknown"))

    doc = {
        "format": "neuroshield-light-weights",
        "format_version": 1,
        "model": "dnn",
        "backend": "sklearn",
        "activation": str(getattr(model, "activation", "relu")),
        "out_activation": str(getattr(model, "out_activation_", "softmax")),
        "classes": ["BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"],
        "n_features": 78,
        "model_version": version,
        "data_source": data_source,
        "source_artefact": model_path.name,
        "source_artefact_sha256": _sha256(model_path),
        "scaler_artefact": scaler_path.name,
        "scaler_artefact_sha256": _sha256(scaler_path),
        "scaler_mean": [float(v) for v in mean],
        "scaler_scale": [float(v) for v in scale],
        "layers": [
            {
                "weights": [[float(v) for v in row] for row in coef],
                "biases": [float(v) for v in bias],
            }
            for coef, bias in zip(model.coefs_, model.intercepts_)
        ],
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(doc), encoding="utf-8")
    print(f"wrote {out_path} ({out_path.stat().st_size} bytes)")
    print(f"  source: {model_path.name} sha256={doc['source_artefact_sha256'][:16]}…")
    print(
        f"  layers: {[len(l['biases']) for l in doc['layers']]} "
        f"(78 -> {' -> '.join(str(len(l['biases'])) for l in doc['layers'])})"
    )
    print(f"  model_version={version} data_source={data_source}")
    return out_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Export the sklearn MLP + scaler to light-weights JSON."
    )
    parser.add_argument(
        "--model", type=Path, default=MODELS_DIR / "neuroshield_dnn.pkl"
    )
    parser.add_argument("--scaler", type=Path, default=MODELS_DIR / "scaler.joblib")
    parser.add_argument("--metrics", type=Path, default=MODELS_DIR / "dnn_metrics.json")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args(argv)
    export(args.model, args.scaler, args.metrics, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
