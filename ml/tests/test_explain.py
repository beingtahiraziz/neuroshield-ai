"""Tests for ml/explain.py — explanations come from a real loaded model."""
from pathlib import Path

import pandas as pd
import pytest
from ml.explain import explain_flow
from ml.inference.engine import ModelNotLoadedError
from ml.preprocessing import feature_keys

SYNTHETIC_CSV = Path(__file__).resolve().parents[2] / "ml" / "data" / "synthetic_flows.csv"


def test_explain_returns_top_schema_features(tiny_engine):
    df = pd.read_csv(SYNTHETIC_CSV, comment="#")
    row = df[df["label"] == "SYNFlood"].iloc[0]
    features = [float(row[k]) for k in feature_keys()]
    out = explain_flow(features, engine=tiny_engine, top_k=5)
    assert out["predicted_class"] in ("BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection")
    assert len(out["top_features"]) == 5
    assert out["explanation_method"]
    for feat in out["top_features"]:
        assert feat["key"] in feature_keys()
        assert feat["name"]
        assert 0.0 <= feat["share"] <= 1.0
    shares = [f["share"] for f in out["top_features"]]
    assert shares == sorted(shares, reverse=True)


def test_explain_without_model_raises():
    with pytest.raises(ModelNotLoadedError):
        explain_flow([0.0] * 78, engine=None)
