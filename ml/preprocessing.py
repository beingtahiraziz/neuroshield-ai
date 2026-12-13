"""Preprocessing for NeuroShield AI — Phase 5.

Single source of truth: ``ml/features/schema_78.json`` (78 CICIDS2017 /
CICFlowMeter features, canonical order). Training and live inference MUST use
this exact order.

Responsibilities:
- load/validate the schema,
- normalise column names (CICFlowMeter CSV headers -> schema keys),
- clean inf / NaN values (never silently drop rows without reporting),
- StandardScaler fit / transform / save / load (joblib),
- label encoding for the five classes BENIGN / PortScan / SYNFlood /
  BruteForce / PacketInjection.

Everything here is backend-agnostic (numpy / pandas / scikit-learn only) so
the backend can import it without TensorFlow.
"""
from __future__ import annotations

import json
import logging
import re
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger(__name__)

SCHEMA_PATH = Path(__file__).parent / "features" / "schema_78.json"

CLASSES: list[str] = [
    "BENIGN",
    "PortScan",
    "SYNFlood",
    "BruteForce",
    "PacketInjection",
]

# Attack classes (everything that is not BENIGN).
ATTACK_CLASSES: frozenset[str] = frozenset(CLASSES[1:])

LABEL_COLUMN_CANDIDATES = ("label", "Label", "LABEL", "class", "Class")

# Large-but-finite replacement for +/-inf. CICFlowMeter emits inf for
# Flow Bytes/s / Flow Packets/s when Flow Duration is 0; capping keeps the
# row instead of discarding real traffic.
INF_REPLACEMENT = 1e9


def load_schema(schema_path: Path | str = SCHEMA_PATH) -> dict:
    """Load and validate the canonical 78-feature schema."""
    schema = json.loads(Path(schema_path).read_text(encoding="utf-8"))
    features = schema.get("features", [])
    if len(features) != 78:
        raise ValueError(f"schema must contain exactly 78 features, got {len(features)}")
    if [f["index"] for f in features] != list(range(1, 79)):
        raise ValueError("schema feature indices must be 1..78 in order")
    keys = [f["key"] for f in features]
    if len(set(keys)) != 78:
        raise ValueError("schema feature keys must be unique")
    if schema.get("classes") != CLASSES:
        raise ValueError(f"schema classes must be {CLASSES}")
    return schema


def feature_keys(schema_path: Path | str = SCHEMA_PATH) -> list[str]:
    """Canonical feature keys in canonical order."""
    return [f["key"] for f in load_schema(schema_path)["features"]]


def feature_names(schema_path: Path | str = SCHEMA_PATH) -> list[str]:
    """Human-readable feature names in canonical order."""
    return [f["name"] for f in load_schema(schema_path)["features"]]


def _normalise_column_name(name: str) -> str:
    """Map one raw column header to a schema key (or itself if unknown).

    Handles CICFlowMeter headers (e.g. ``" Destination Port"``,
    ``"Flow Bytes/s"``, ``"Fwd Header Length.1"``, ``"Init_Win_bytes_forward"``)
    as well as already-normalised snake_case keys.
    """
    raw = name.strip()
    if raw in feature_keys():
        return raw
    schema = load_schema()
    for feat in schema["features"]:
        if feat["name"] == raw:
            return feat["key"]
    # Generic snake_case normalisation.
    key = raw.lower()
    key = key.replace("/", "_per_")
    key = re.sub(r"[^a-z0-9]+", "_", key).strip("_")
    key = key.replace("fwd_header_length_1", "fwd_header_length1")
    return key


def normalise_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Rename a DataFrame's columns to schema keys where recognisable."""
    return df.rename(columns={c: _normalise_column_name(str(c)) for c in df.columns})


def find_label_column(df: pd.DataFrame) -> str | None:
    for candidate in LABEL_COLUMN_CANDIDATES:
        if candidate in df.columns:
            return candidate
    return None


def clean_features(df: pd.DataFrame, keys: list[str] | None = None) -> pd.DataFrame:
    """Return a numeric frame with exactly the schema columns, cleaned.

    - coerces to numeric (non-numeric -> NaN),
    - replaces +/-inf with a large finite cap (``INF_REPLACEMENT``),
    - replaces NaN with the column median (0.0 if the whole column is NaN),
    - drops any column not in the schema, adds missing schema columns as 0.0.
    """
    keys = keys or feature_keys()
    out = normalise_columns(df)
    missing = [k for k in keys if k not in out.columns]
    for key in missing:
        out[key] = 0.0
    frame = out[keys].copy()
    for col in frame.columns:
        frame[col] = pd.to_numeric(frame[col], errors="coerce")
    report = {
        "rows": int(len(frame)),
        "inf_values_replaced": int(np.isinf(frame.to_numpy(dtype=float)).sum()),
        "nan_values_filled": int(frame.isna().sum().sum()),
        "missing_columns_added": missing,
    }
    frame = frame.replace([np.inf, -np.inf], INF_REPLACEMENT)
    medians = frame.median(numeric_only=True)
    frame = frame.fillna(medians).fillna(0.0)
    frame = frame.astype(float)
    if not np.isfinite(frame.to_numpy()).all():
        raise ValueError("clean_features: non-finite values remain after cleaning")
    logger.info("clean_features: %s", report)
    return frame


def encode_labels(labels: pd.Series | list[str]) -> np.ndarray:
    """Encode class names to integer ids following the schema order."""
    mapping = {name: i for i, name in enumerate(CLASSES)}
    unknown = sorted({str(v) for v in labels if str(v) not in mapping})
    if unknown:
        raise ValueError(f"unknown label(s): {unknown}; expected one of {CLASSES}")
    return np.array([mapping[str(v)] for v in labels], dtype=int)


def decode_labels(ids: np.ndarray | list[int]) -> list[str]:
    return [CLASSES[int(i)] for i in ids]


def binary_verdict(class_name: str) -> str:
    """Map a predicted class to a binary verdict: BENIGN or ATTACK."""
    return "BENIGN" if class_name == "BENIGN" else "ATTACK"


class FeaturePreprocessor:
    """StandardScaler wrapper bound to the 78-feature schema.

    Fit on training data, save with joblib, load for inference. The scaler
    is only ever fitted on data the caller supplies — never on live traffic.
    """

    def __init__(self, scaler: StandardScaler | None = None) -> None:
        self.scaler = scaler or StandardScaler()
        self.keys = feature_keys()
        self.fitted = False

    def fit(self, X: pd.DataFrame | np.ndarray) -> "FeaturePreprocessor":
        arr = self._to_array(X)
        self.scaler.fit(arr)
        self.fitted = True
        return self

    def transform(self, X: pd.DataFrame | np.ndarray) -> np.ndarray:
        if not self.fitted:
            raise RuntimeError("preprocessor not fitted — call fit() or load() first")
        return self.scaler.transform(self._to_array(X))

    def fit_transform(self, X: pd.DataFrame | np.ndarray) -> np.ndarray:
        arr = self._to_array(X)
        out = self.scaler.fit_transform(arr)
        self.fitted = True
        return np.asarray(out, dtype=float)

    def inverse_transform(self, X: np.ndarray) -> np.ndarray:
        if not self.fitted:
            raise RuntimeError("preprocessor not fitted — call fit() or load() first")
        return self.scaler.inverse_transform(np.asarray(X, dtype=float))

    def save(self, path: Path | str) -> Path:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump({"scaler": self.scaler, "keys": self.keys, "fitted": self.fitted}, path)
        logger.info("saved preprocessor to %s", path)
        return path

    @classmethod
    def load(cls, path: Path | str) -> "FeaturePreprocessor":
        payload = joblib.load(path)
        pre = cls(scaler=payload["scaler"])
        pre.keys = payload.get("keys", feature_keys())
        pre.fitted = bool(payload.get("fitted", True))
        return pre

    def _to_array(self, X: pd.DataFrame | np.ndarray) -> np.ndarray:
        if isinstance(X, pd.DataFrame):
            frame = clean_features(X, keys=self.keys)
            return frame.to_numpy(dtype=float)
        arr = np.asarray(X, dtype=float)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        if arr.shape[1] != 78:
            raise ValueError(f"expected 78 features, got {arr.shape[1]}")
        arr = np.where(np.isinf(arr), INF_REPLACEMENT, arr)
        arr = np.where(np.isnan(arr), 0.0, arr)
        return arr


def load_csv(path: Path | str) -> tuple[pd.DataFrame, np.ndarray]:
    """Load a labelled flow CSV and return (cleaned features, encoded labels)."""
    df = pd.read_csv(path, comment="#")  # synthetic files carry a '# SYNTHETIC' header line
    label_col = find_label_column(df)
    if label_col is None:
        raise ValueError(f"no label column found in {path} (looked for {LABEL_COLUMN_CANDIDATES})")
    y = encode_labels(df[label_col])
    X = clean_features(df)
    return X, y
