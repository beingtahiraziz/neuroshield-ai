"""Tests for ml/preprocessing.py — schema, cleaning, scaler, labels."""
import math

import numpy as np
import pandas as pd
import pytest

from ml.preprocessing import (
    CLASSES,
    FeaturePreprocessor,
    binary_verdict,
    clean_features,
    decode_labels,
    encode_labels,
    feature_keys,
    load_schema,
    normalise_columns,
)


def test_schema_has_78_features_in_order():
    schema = load_schema()
    assert schema["feature_count"] == 78
    assert len(schema["features"]) == 78
    assert [f["index"] for f in schema["features"]] == list(range(1, 79))
    assert schema["classes"] == CLASSES
    assert len(set(feature_keys())) == 78


def test_normalise_columns_handles_cicflowmeter_headers():
    df = pd.DataFrame({
        " Destination Port": [80],
        "Flow Duration": [1000],
        "Flow Bytes/s": [12.5],
        "Fwd Header Length.1": [40],
        "Init_Win_bytes_forward": [29200],
        "Label": ["BENIGN"],
    })
    out = normalise_columns(df)
    assert "destination_port" in out.columns
    assert "flow_duration" in out.columns
    assert "flow_bytes_per_s" in out.columns
    assert "fwd_header_length1" in out.columns
    assert "init_win_bytes_forward" in out.columns


def test_clean_features_handles_inf_and_nan():
    keys = feature_keys()
    df = pd.DataFrame({k: [1.0, 2.0, 3.0] for k in keys})
    df.loc[0, "flow_bytes_per_s"] = math.inf
    df.loc[1, "flow_bytes_per_s"] = -math.inf
    df.loc[2, "flow_bytes_per_s"] = math.nan
    df.loc[0, "flow_duration"] = math.nan
    cleaned = clean_features(df)
    assert cleaned.shape == (3, 78)
    assert np.isfinite(cleaned.to_numpy()).all()
    # inf capped at the large finite replacement, NaN filled with median
    assert cleaned.loc[0, "flow_bytes_per_s"] == 1e9
    assert cleaned.loc[1, "flow_bytes_per_s"] == 1e9
    assert cleaned.loc[2, "flow_bytes_per_s"] == 1e9  # median of [1e9, 1e9] after cap
    assert cleaned.loc[0, "flow_duration"] == 2.5  # median of [2.0, 3.0]


def test_clean_features_adds_missing_columns_as_zero():
    df = pd.DataFrame({"destination_port": [443], "flow_duration": [10.0]})
    cleaned = clean_features(df)
    assert list(cleaned.columns) == feature_keys()
    assert cleaned.loc[0, "total_fwd_packets"] == 0.0


def test_scaler_round_trip():
    rng = np.random.default_rng(0)
    X = pd.DataFrame(rng.normal(100, 15, size=(50, 78)), columns=feature_keys())
    pre = FeaturePreprocessor()
    scaled = pre.fit_transform(X)
    assert scaled.shape == (50, 78)
    assert abs(scaled.mean()) < 1e-9
    restored = pre.inverse_transform(scaled)
    assert np.allclose(restored, X.to_numpy(), atol=1e-6)


def test_scaler_save_load_round_trip(tmp_path):
    rng = np.random.default_rng(1)
    X = rng.normal(0, 1, size=(20, 78))
    pre = FeaturePreprocessor().fit(X)
    path = pre.save(tmp_path / "scaler.joblib")
    loaded = FeaturePreprocessor.load(path)
    assert np.allclose(loaded.transform(X), pre.transform(X))


def test_scaler_refuses_before_fit():
    pre = FeaturePreprocessor()
    with pytest.raises(RuntimeError):
        pre.transform(np.zeros((1, 78)))


def test_label_encoding_round_trip():
    ids = encode_labels(["BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"])
    assert list(ids) == [0, 1, 2, 3, 4]
    assert decode_labels(ids) == CLASSES
    with pytest.raises(ValueError):
        encode_labels(["BENIGN", "NotAClass"])


def test_binary_verdict():
    assert binary_verdict("BENIGN") == "BENIGN"
    for attack in ("PortScan", "SYNFlood", "BruteForce", "PacketInjection"):
        assert binary_verdict(attack) == "ATTACK"
