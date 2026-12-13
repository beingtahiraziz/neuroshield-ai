"""Tests for train / evaluate / baseline on a tiny synthetic subset.

All metrics here are SYNTHETIC (generated fixture data) — the tests assert
shape, ranges and labelling, never any real-world performance claim.
"""
import json

from ml import model_utils as mu
from ml.baseline_random_forest import train_baseline
from ml.data.generate_synthetic import generate
from ml.evaluate import evaluate
from ml.train import train


def test_train_produces_artefacts_and_synthetic_metrics(tmp_path, monkeypatch):
    monkeypatch.setattr(mu, "REGISTRY_PATH", tmp_path / "registry.json")
    csv_path = generate(n=200, seed=99, out=tmp_path / "synthetic_flows.csv")
    metrics = train(csv_path=csv_path, backend="sklearn", out_dir=tmp_path,
                    version="v0.0.0-test")
    assert (tmp_path / "neuroshield_dnn.pkl").exists()
    assert (tmp_path / "scaler.joblib").exists()
    assert (tmp_path / "dnn_metrics.json").exists()
    assert metrics["data_source"] == "synthetic"
    assert metrics["backend"] == "sklearn"
    assert 0.0 <= metrics["accuracy"] <= 1.0
    assert metrics["n_samples"] == 40  # 20% of 200
    assert set(metrics["per_class"]) == {
        "BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"}
    for per in metrics["per_class"].values():
        assert 0.0 <= per["precision"] <= 1.0
        assert 0.0 <= per["recall"] <= 1.0
        assert 0.0 <= per["f1"] <= 1.0
    registry = json.loads((tmp_path / "registry.json").read_text())
    assert registry["models"][0]["data_source"] == "synthetic"


def test_evaluate_reproduces_measured_metrics(tiny_model_dir):
    csv_path = tiny_model_dir / "synthetic_flows.csv"
    metrics = evaluate(csv_path=csv_path, model="dnn", model_dir=tiny_model_dir)
    assert metrics["data_source"] == "synthetic"
    assert metrics["n_test"] == 40
    assert 0.0 <= metrics["accuracy"] <= 1.0
    assert metrics["backend"] == "sklearn"


def test_random_forest_baseline_runs_on_tiny_subset(tmp_path, monkeypatch):
    monkeypatch.setattr(mu, "REGISTRY_PATH", tmp_path / "registry.json")
    csv_path = generate(n=200, seed=99, out=tmp_path / "synthetic_flows.csv")
    metrics = train_baseline(csv_path=csv_path, out_dir=tmp_path,
                             version="v0.0.0-test", n_estimators=20)
    assert (tmp_path / "neuroshield_rf.pkl").exists()
    assert metrics["model"] == "random_forest"
    assert metrics["data_source"] == "synthetic"
    assert 0.0 <= metrics["accuracy"] <= 1.0
