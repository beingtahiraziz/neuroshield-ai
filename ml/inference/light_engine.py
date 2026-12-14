"""Pure-stdlib light inference engine — no numpy / sklearn / scipy / pandas.

Reads ONLY ``ml/models/neuroshield_dnn_weights.json`` (written by
``ml/export_light_weights.py``) and scores 78-feature rows with a plain
Python MLP forward pass. This is the engine that runs inside Vercel
serverless functions, where the scientific stack cannot be installed
(250 MB function limit).

Output contract is identical to :class:`ml.inference.engine.DetectionEngine`
(``predicted_class``, ``confidence``, ``probabilities``,
``probabilities_list``, ``verdict``, ``model``, ``backend``,
``model_version``, ``data_source``) — the only difference is
``backend == "light"``.

Honest limits:
* Supports ONLY the exported MLP shape: ReLU hidden layers + softmax
  output, 78 features, the 5 classes in ``ml/features/schema_78.json``.
  Any other activation / shape raises at load time instead of guessing.
* Feature keys/names come from ``schema_78.json`` read with stdlib
  ``json`` — never from ``ml.preprocessing`` (which needs numpy).

Explainability (:meth:`LightDetectionEngine.explain`) uses the same
method as ``ml/explain.py`` for the sklearn MLP: contribution of
feature ``j`` is ``|scaled_x[j]| * sum_h |W1[j, h]|`` — the magnitude
of the first-layer weights fanning out of that input. It answers
"which inputs does this network listen to most for this flow", not a
causal claim; the method is labelled as such in the returned dict.
"""

from __future__ import annotations

import json
import logging
import math
from pathlib import Path

logger = logging.getLogger(__name__)

_ML_DIR = Path(__file__).resolve().parents[1]
MODELS_DIR = _ML_DIR / "models"
SCHEMA_PATH = _ML_DIR / "features" / "schema_78.json"
DEFAULT_WEIGHTS_PATH = MODELS_DIR / "neuroshield_dnn_weights.json"

# Must match the classes in ml/features/schema_78.json (checked at load).
CLASSES: list[str] = [
    "BENIGN",
    "PortScan",
    "SYNFlood",
    "BruteForce",
    "PacketInjection",
]

N_FEATURES = 78
INF_REPLACEMENT = 1e9

# Cache the schema (keys/names) once per process — it never changes at runtime.
_schema_cache: dict | None = None


class LightModelNotLoadedError(RuntimeError):
    """Raised when scoring is attempted without loaded light weights."""


def _load_schema() -> dict:
    """Canonical 78-feature schema, read with stdlib json only."""
    global _schema_cache
    if _schema_cache is None:
        schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
        features = schema.get("features", [])
        if len(features) != 78:
            raise ValueError(
                f"schema must contain exactly 78 features, got {len(features)}"
            )
        if schema.get("classes") != CLASSES:
            raise ValueError(f"schema classes must be {CLASSES}")
        _schema_cache = schema
    return _schema_cache


def feature_keys() -> list[str]:
    """Canonical feature keys in canonical order (stdlib only)."""
    return [f["key"] for f in _load_schema()["features"]]


def feature_names() -> list[str]:
    """Human-readable feature names in canonical order (stdlib only)."""
    return [f["name"] for f in _load_schema()["features"]]


def binary_verdict(class_name: str) -> str:
    """Map a predicted class to a binary verdict: BENIGN or ATTACK."""
    return "BENIGN" if class_name == "BENIGN" else "ATTACK"


class LightDetectionEngine:
    """MLP forward pass in pure Python, weights from the JSON export."""

    # Marker so callers (detection_service) can tell the engines apart
    # without importing the sklearn engine.
    is_light = True

    def __init__(self, weights_path: Path | str = DEFAULT_WEIGHTS_PATH) -> None:
        self.weights_path = Path(weights_path)
        self.mean: list[float] | None = None
        self.scale: list[float] | None = None
        # layers: list of (weights, biases); weights[i][h] = W[layer][in][out].
        self.layers: list[tuple[list[list[float]], list[float]]] = []
        self.model_name: str | None = None
        self.backend: str | None = "light"
        self.version: str | None = None
        self.data_source: str | None = None
        self._loaded = False

    @property
    def loaded(self) -> bool:
        return self._loaded

    def load(self) -> LightDetectionEngine:
        """Load + validate the weights JSON. Raises FileNotFoundError if absent."""
        if not self.weights_path.exists():
            raise FileNotFoundError(
                f"no light weights found at {self.weights_path} — run "
                "`python -m ml.export_light_weights` first. "
                "No verdict can be produced without weights."
            )
        doc = json.loads(self.weights_path.read_text(encoding="utf-8"))
        if doc.get("format") != "neuroshield-light-weights":
            raise ValueError(
                f"{self.weights_path} is not a light-weights file "
                f"(format={doc.get('format')!r})"
            )
        if doc.get("format_version") != 1:
            raise ValueError(
                f"unsupported light-weights format_version "
                f"{doc.get('format_version')!r}; expected 1"
            )
        if doc.get("activation") != "relu" or doc.get("out_activation") != "softmax":
            raise ValueError(
                "light engine supports only ReLU hidden layers + softmax "
                f"output, got {doc.get('activation')!r} / "
                f"{doc.get('out_activation')!r}"
            )
        if doc.get("classes") != CLASSES or doc.get("n_features") != N_FEATURES:
            raise ValueError(
                f"light weights are for {doc.get('classes')} / "
                f"{doc.get('n_features')} features, expected {CLASSES} / 78"
            )
        mean = [float(v) for v in doc["scaler_mean"]]
        scale = [float(v) for v in doc["scaler_scale"]]
        if len(mean) != N_FEATURES or len(scale) != N_FEATURES:
            raise ValueError("scaler mean/scale must each have 78 entries")
        if any(not math.isfinite(v) for v in mean + scale) or any(
            v == 0.0 for v in scale
        ):
            raise ValueError("scaler mean/scale must be finite and scale non-zero")

        layers: list[tuple[list[list[float]], list[float]]] = []
        expected_in = N_FEATURES
        for layer in doc["layers"]:
            weights = [[float(v) for v in row] for row in layer["weights"]]
            biases = [float(v) for v in layer["biases"]]
            if not weights or len(weights) != expected_in:
                raise ValueError(
                    f"layer weights have {len(weights)} inputs, "
                    f"expected {expected_in}"
                )
            n_out = len(weights[0])
            if any(len(row) != n_out for row in weights) or len(biases) != n_out:
                raise ValueError("ragged layer weights/biases in light-weights file")
            layers.append((weights, biases))
            expected_in = n_out
        if expected_in != len(CLASSES):
            raise ValueError(
                f"final layer has {expected_in} outputs, expected {len(CLASSES)}"
            )

        self.mean = mean
        self.scale = scale
        self.layers = layers
        self.model_name = str(doc.get("model", "dnn"))
        self.version = str(doc.get("model_version", "unknown"))
        self.data_source = str(doc.get("data_source", "unknown"))
        self._loaded = True
        logger.info(
            "loaded light weights %s (layers %s, version=%s, data_source=%s)",
            self.weights_path.name,
            [len(b) for _, b in layers],
            self.version,
            self.data_source,
        )
        return self

    def ensure_loaded(self) -> LightDetectionEngine:
        if not self._loaded:
            self.load()
        return self

    def _prepare(self, features) -> list[float]:
        """Accept a 78-float list or a dict of schema keys (same input as
        the sklearn engine). Inf -> 1e9, NaN -> 0.0."""
        if isinstance(features, dict):
            keys = feature_keys()
            missing = [k for k in keys if k not in features]
            if missing:
                raise ValueError(
                    f"missing feature(s): {missing[:5]}"
                    f"{'...' if len(missing) > 5 else ''}"
                )
            row = [float(features[k]) for k in keys]
        else:
            if (
                len(features) == 1
                and isinstance(features[0], (list, tuple))
                and len(features[0]) == N_FEATURES
            ):
                features = features[0]
            row = [float(v) for v in features]
            if len(row) != N_FEATURES:
                raise ValueError(f"expected 78 features, got {len(row)}")
        cleaned: list[float] = []
        for v in row:
            if math.isnan(v):
                cleaned.append(0.0)
            elif math.isinf(v):
                cleaned.append(INF_REPLACEMENT if v > 0 else -INF_REPLACEMENT)
            else:
                cleaned.append(v)
        return cleaned

    def _scale(self, row: list[float]) -> list[float]:
        assert self.mean is not None and self.scale is not None
        return [(x - m) / s for x, m, s in zip(row, self.mean, self.scale)]

    @staticmethod
    def _forward(
        scaled: list[float],
        layers: list[tuple[list[list[float]], list[float]]],
    ) -> list[float]:
        """MLP forward pass: ReLU hidden layers, softmax output."""
        current = scaled
        for layer_idx, (weights, biases) in enumerate(layers):
            last = layer_idx == len(layers) - 1
            out: list[float] = []
            for h in range(len(biases)):
                total = biases[h]
                for i, x in enumerate(current):
                    total += x * weights[i][h]
                if not last and total < 0.0:
                    total = 0.0
                out.append(total)
            current = out
        top = max(current)
        exps = [math.exp(v - top) for v in current]
        denom = sum(exps)
        return [e / denom for e in exps]

    def _probabilities(self, scaled: list[float]) -> list[float]:
        proba = self._forward(scaled, self.layers)
        if len(proba) != len(CLASSES):
            raise RuntimeError(
                f"light model returned {len(proba)} class probabilities, "
                f"expected {len(CLASSES)}"
            )
        return proba

    def score(self, features) -> dict:
        """Score one 78-feature row. Same dict contract as the sklearn engine."""
        if not self._loaded or self.mean is None or self.scale is None:
            raise LightModelNotLoadedError(
                "no light weights loaded — call load() first. No verdict is "
                "produced without weights."
            )
        row = self._prepare(features)
        proba = self._probabilities(self._scale(row))
        idx = max(range(len(proba)), key=lambda i: proba[i])
        predicted = CLASSES[idx]
        return {
            "predicted_class": predicted,
            "confidence": round(float(proba[idx]), 4),
            "probabilities": {
                cls: round(float(p), 4) for cls, p in zip(CLASSES, proba)
            },
            "probabilities_list": [round(float(p), 4) for p in proba],
            "verdict": binary_verdict(predicted),
            "model": self.model_name,
            "backend": self.backend,
            "model_version": self.version,
            "data_source": self.data_source,
        }

    def first_layer_magnitudes(self) -> list[float]:
        """Per-feature ``sum_h |W1[j, h]|`` — how much the network listens
        to each input. Same quantity ``ml/explain.py`` uses for the sklearn
        MLP; see :meth:`explain` for what it does and does not mean."""
        if not self._loaded or not self.layers:
            raise LightModelNotLoadedError(
                "no light weights loaded — call load() first"
            )
        weights = self.layers[0][0]  # (78, hidden)
        return [sum(abs(w) for w in row) for row in weights]

    def explain(self, features, top_k: int = 5) -> dict:
        """Top contributing features for one scored flow.

        Method: contribution of feature ``j`` is
        ``|scaled_x[j]| * sum_h |W1[j, h]|`` — first-layer weight
        magnitude, the same method ``ml/explain.py`` uses for the sklearn
        MLP. It answers "which inputs does this network listen to most
        for this flow", not a causal claim.
        """
        result = self.score(features)
        row = self._prepare(features)
        scaled = self._scale(row)
        magnitudes = self.first_layer_magnitudes()
        contributions = [abs(s) * m for s, m in zip(scaled, magnitudes)]
        keys = feature_keys()
        names = feature_names()
        order = sorted(
            range(len(contributions)), key=lambda i: contributions[i], reverse=True
        )[:top_k]
        total = sum(contributions) or 1.0
        top = [
            {
                "key": keys[i],
                "name": names[i],
                "raw_value": round(float(row[i]), 4),
                "scaled_value": round(float(scaled[i]), 4),
                "contribution": round(float(contributions[i]), 4),
                "share": round(float(contributions[i]) / total, 4),
            }
            for i in order
        ]
        return {
            **result,
            "explanation_method": "first-layer weight magnitude (light engine)",
            "top_features": top,
        }
