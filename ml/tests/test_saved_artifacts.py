"""Regression tests for the SAVED production artefacts in ml/models/.

These are the deliberate exception to the conftest rule ("tests never
depend on committed artefacts"): the saved DNN/RF pickles and the light
weights JSON are what the live service actually loads, and a stale pickle
breaks silently until someone tries to use it.

Background: on 2026-12-21 the saved ``neuroshield_rf.pkl`` (written under
scikit-learn 1.7.2) could not be unpickled under the project's scikit-learn
1.10.0 — ``TypeError: __cinit__() takes exactly 4 positional arguments
(3 given)`` from ``sklearn/tree/_tree.pyx`` — so ``python -m ml.evaluate
--model rf`` failed and the RF metrics in ``rf_metrics.json`` could not be
re-verified. The fix was retraining the RF under the current sklearn and
re-exporting the light weights so their recorded sha256 values match the
current artefact files. These tests catch any recurrence.

Tests skip (not fail) when the artefacts are absent — e.g. a fresh
checkout, where the gitignored ``*.pkl`` / ``*.joblib`` files do not exist
yet. When the artefacts ARE present, they must load and score.
"""
import hashlib
import json
from pathlib import Path

import pytest
from ml.inference.engine import DetectionEngine
from ml.inference.light_engine import LightDetectionEngine
from ml.preprocessing import CLASSES, feature_keys

REPO_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = REPO_ROOT / "ml" / "models"
SYNTHETIC_CSV = REPO_ROOT / "ml" / "data" / "synthetic_flows.csv"

DNN_PKL = MODELS_DIR / "neuroshield_dnn.pkl"
RF_PKL = MODELS_DIR / "neuroshield_rf.pkl"
SCALER = MODELS_DIR / "scaler.joblib"
WEIGHTS_JSON = MODELS_DIR / "neuroshield_dnn_weights.json"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _zero_row() -> list[float]:
    return [0.0] * 78


def test_saved_dnn_artifact_loads_and_scores():
    pytest.importorskip("sklearn")
    if not DNN_PKL.exists() or not SCALER.exists():
        pytest.skip("saved DNN artefact / scaler not present in this checkout")
    engine = DetectionEngine(model_dir=MODELS_DIR)
    engine.load(model="dnn")
    result = engine.score(_zero_row())
    assert result["predicted_class"] in CLASSES
    assert 0.0 <= result["confidence"] <= 1.0
    assert abs(sum(result["probabilities_list"]) - 1.0) < 0.05


def test_saved_rf_artifact_loads_and_scores():
    """Regression test for the 2026-12-21 stale-pickle breakage (see module docstring)."""
    pytest.importorskip("sklearn")
    if not RF_PKL.exists() or not SCALER.exists():
        pytest.skip("saved RF artefact / scaler not present in this checkout")
    engine = DetectionEngine(model_dir=MODELS_DIR)
    engine.load(model="rf")  # raises if the pickle cannot be unpickled
    result = engine.score(_zero_row())
    assert result["predicted_class"] in CLASSES
    assert 0.0 <= result["confidence"] <= 1.0
    assert abs(sum(result["probabilities_list"]) - 1.0) < 0.05


def test_saved_light_weights_match_live_artifacts():
    """The weights JSON must record the sha256 of the artefacts on disk.

    Retraining rewrites the pickle bytes (even with identical values), so a
    stale export is only visible via the recorded hashes.
    """
    if not WEIGHTS_JSON.exists():
        pytest.skip("light weights JSON not present in this checkout")
    doc = json.loads(WEIGHTS_JSON.read_text(encoding="utf-8"))
    if DNN_PKL.exists():
        assert doc["source_artefact_sha256"] == _sha256(DNN_PKL), (
            "light weights were exported from a different neuroshield_dnn.pkl "
            "than the one on disk — re-run `python -m ml.export_light_weights`"
        )
    if SCALER.exists():
        assert doc["scaler_artefact_sha256"] == _sha256(SCALER), (
            "light weights embed a different scaler than the one on disk — "
            "re-run `python -m ml.export_light_weights`"
        )
    assert [len(layer["weights"]) for layer in doc["layers"]] == [78, 256, 128, 64]
    assert len(doc["layers"][-1]["weights"][0]) == 5


def test_saved_light_engine_scores_and_matches_sklearn():
    if not WEIGHTS_JSON.exists() or not DNN_PKL.exists():
        pytest.skip("saved weights / DNN artefact not present in this checkout")
    light = LightDetectionEngine().load()
    sklearn_engine = DetectionEngine(model_dir=MODELS_DIR)
    sklearn_engine.load(model="dnn")
    row = {k: 0.0 for k in feature_keys()}
    a = light.score(row)["probabilities_list"]
    b = sklearn_engine.score(row)["probabilities_list"]
    assert light.score(row)["predicted_class"] == sklearn_engine.score(row)["predicted_class"]
    assert max(abs(x - y) for x, y in zip(a, b)) < 1e-3
