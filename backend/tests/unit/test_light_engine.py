"""Parity: pure-stdlib light engine vs the sklearn engine.

The light engine (``ml/inference/light_engine.py``) must reproduce the
sklearn MLP exactly — same predicted class, confidence within 1e-6 —
on real synthetic flows, and POST /flows/score must return the same
verdicts when the app is forced into light mode
(NEUROSHIELD_LIGHT_ENGINE=1). The sklearn side is skipped gracefully
if sklearn is not importable in this environment (it is installed in
the project's venv, so it runs here).
"""

import pytest
from ml.inference.light_engine import LightDetectionEngine

try:
    from ml.inference.engine import DetectionEngine
except ImportError:
    DetectionEngine = None  # type: ignore[assignment]

from app.services import detection_service

CLASSES = ["BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"]


@pytest.fixture()
def sklearn_engine():
    if DetectionEngine is None:
        pytest.skip("sklearn engine unavailable in this environment")
    models_dir = DetectionEngine().model_dir
    if (
        not (models_dir / "neuroshield_dnn.pkl").exists()
        and not (models_dir / "neuroshield_dnn.keras").exists()
    ):
        pytest.skip(
            "sklearn/Keras binary is not bundled; light export is tested directly"
        )
    return DetectionEngine().load(model="dnn")


def test_light_engine_matches_sklearn_on_all_classes(
    score_row, sklearn_engine, model_available
):
    """Same synthetic flow -> same class, confidence within 1e-6, both engines."""
    light_engine = LightDetectionEngine().load()
    assert sklearn_engine.backend == "sklearn"
    assert light_engine.backend == "light"
    assert light_engine.version == sklearn_engine.version
    assert light_engine.data_source == sklearn_engine.data_source
    for label in CLASSES:
        row = score_row(label)
        expected = sklearn_engine.score(row)
        got = light_engine.score(row)
        assert got["predicted_class"] == expected["predicted_class"] == label
        assert abs(got["confidence"] - expected["confidence"]) <= 1e-6
        assert got["verdict"] == expected["verdict"]
        for cls in CLASSES:
            assert (
                abs(got["probabilities"][cls] - expected["probabilities"][cls]) <= 1e-6
            )


def test_light_engine_accepts_feature_dict(score_row, sklearn_engine, model_available):
    """Dict input scores identically to list input on both engines."""
    from ml.preprocessing import feature_keys

    row = score_row("SYNFlood")
    as_dict = {k: v for k, v in zip(feature_keys(), row)}
    light_engine = LightDetectionEngine().load()
    assert (
        light_engine.score(as_dict)["predicted_class"]
        == sklearn_engine.score(as_dict)["predicted_class"]
        == "SYNFlood"
    )


def test_light_explain_matches_sklearn_explain(
    score_row, sklearn_engine, model_available
):
    """Top-5 contributing features agree between the light and sklearn
    explainers (same first-layer weight magnitude method)."""
    from ml.explain import explain_flow

    light_engine = LightDetectionEngine().load()
    row = score_row("PortScan")
    expected = explain_flow(row, engine=sklearn_engine, top_k=5)
    got = light_engine.explain(row, top_k=5)
    assert "first-layer weight magnitude" in got["explanation_method"]
    assert "first-layer weight magnitude" in expected["explanation_method"]
    assert [f["key"] for f in got["top_features"]] == [
        f["key"] for f in expected["top_features"]
    ]
    for g, e in zip(got["top_features"], expected["top_features"]):
        assert abs(g["contribution"] - e["contribution"]) <= 1e-4


def test_light_engine_rejects_wrong_feature_count():
    engine = LightDetectionEngine().load()
    with pytest.raises(ValueError):
        engine.score([0.0] * 77)
    with pytest.raises(ValueError):
        engine.score({"destination_port": 80.0})


def test_light_engine_missing_weights_raises(tmp_path):
    from ml.inference.light_engine import LightModelNotLoadedError

    engine = LightDetectionEngine(weights_path=tmp_path / "nope.json")
    with pytest.raises(FileNotFoundError):
        engine.load()
    with pytest.raises(LightModelNotLoadedError):
        engine.score([0.0] * 78)


def test_get_engine_forces_light_with_env_flag(monkeypatch):
    """NEUROSHIELD_LIGHT_ENGINE=1 selects the light engine."""
    monkeypatch.setenv("NEUROSHIELD_LIGHT_ENGINE", "1")
    detection_service.reset_engine()
    try:
        engine = detection_service.get_engine()
        assert getattr(engine, "is_light", False) is True
        assert engine.backend == "light"
    finally:
        detection_service.reset_engine()


def test_light_mode_api_returns_same_verdicts(
    client, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    """End-to-end: with the flag forced, POST /flows/score returns the
    same verdicts as the sklearn path, backend labelled "light", and a
    real top-5 explanation."""
    monkeypatch.setenv("NEUROSHIELD_LIGHT_ENGINE", "1")
    detection_service.reset_engine()
    for label in CLASSES:
        r = client.post(
            "/api/v1/flows/score",
            json={"features": score_row(label)},
            headers=authed,
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["backend"] == "light"
        assert body["predicted_class"] == label
        assert body["verdict"] == ("BENIGN" if label == "BENIGN" else "ATTACK")
        explanation = body["explanation"]
        assert explanation["method"] == "first-layer weight magnitude (light engine)"
        assert len(explanation["top_features"]) == 5
        assert all(
            "key" in f and "contribution" in f for f in explanation["top_features"]
        )
