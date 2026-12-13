"""Tests for the inference engine — real model, real scores, no fakes."""
import numpy as np
import pandas as pd
import pytest
from pathlib import Path

from ml.inference.engine import DetectionEngine, ModelNotLoadedError
from ml.preprocessing import CLASSES, feature_keys

REPO_ROOT = Path(__file__).resolve().parents[2]
SYNTHETIC_CSV = REPO_ROOT / "ml" / "data" / "synthetic_flows.csv"


def _benign_row():
    df = pd.read_csv(SYNTHETIC_CSV, comment="#")
    row = df[df["label"] == "BENIGN"].iloc[0]
    return [float(row[k]) for k in feature_keys()], df


def test_engine_scores_known_input(tiny_engine):
    row, _ = _benign_row()
    result = tiny_engine.score(row)
    assert result["predicted_class"] in CLASSES
    assert 0.0 <= result["confidence"] <= 1.0
    assert result["verdict"] in ("BENIGN", "ATTACK")
    assert result["verdict"] == ("BENIGN" if result["predicted_class"] == "BENIGN" else "ATTACK")
    assert set(result["probabilities"]) == set(CLASSES)
    assert abs(sum(result["probabilities_list"]) - 1.0) < 0.05
    assert result["data_source"] == "synthetic"
    assert result["backend"] == "sklearn"


def test_engine_accepts_feature_dict(tiny_engine):
    row, df = _benign_row()
    as_dict = {k: v for k, v in zip(feature_keys(), row)}
    result = tiny_engine.score(as_dict)
    assert result["predicted_class"] in CLASSES
    assert 0.0 <= result["confidence"] <= 1.0


def test_engine_rejects_wrong_feature_count(tiny_engine):
    with pytest.raises(ValueError):
        tiny_engine.score([0.0] * 77)
    with pytest.raises(ValueError):
        tiny_engine.score({"destination_port": 80.0})


def test_engine_missing_model_raises_not_fakes(tmp_path):
    engine = DetectionEngine(model_dir=tmp_path)
    with pytest.raises(FileNotFoundError):
        engine.load(model="dnn")
    with pytest.raises(ModelNotLoadedError):
        engine.score([0.0] * 78)


def test_engine_scores_all_five_classes_present(tiny_engine):
    df = pd.read_csv(SYNTHETIC_CSV, comment="#")
    seen = set()
    for label in CLASSES:
        row = df[df["label"] == label].iloc[0]
        result = tiny_engine.score([float(row[k]) for k in feature_keys()])
        seen.add(result["predicted_class"])
        assert 0.0 <= result["confidence"] <= 1.0
    # The tiny model should recover at least most classes on training-like rows.
    assert len(seen) >= 4
