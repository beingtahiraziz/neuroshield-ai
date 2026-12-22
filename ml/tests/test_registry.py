"""Model registry: train.py / baseline_random_forest.py must record the
backend actually used, measured metrics and artefact hashes.

Registry entries are the only place model provenance is recorded, so
this test pins the contract: every entry has a backend, an artefact
whose sha256 matches the file on disk, measured metrics and a
data_source. Synthetic metrics must never be mistaken for CICIDS2017
results — the registry note says so.
"""
import hashlib
import json
from pathlib import Path

MODELS_DIR = Path(__file__).resolve().parents[1] / "models"
REGISTRY = MODELS_DIR / "registry.json"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_registry_exists_and_covers_both_models():
    reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
    names = {m["name"] for m in reg["models"]}
    assert {"neuroshield_dnn", "neuroshield_rf"} <= names
    assert "CICIDS2017" in reg["note"]
    assert "not a result recorded here" in reg["note"]


def test_registry_entries_have_backend_metrics_and_matching_hash():
    reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
    for entry in reg["models"]:
        assert entry["backend"] in ("sklearn", "tensorflow")
        assert entry["data_source"] == "synthetic"
        artefact = MODELS_DIR / entry["artefact"]
        # Model pickle/Keras binaries are intentionally not committed. The
        # DNN's checked-in light weights are an export of the trained MLP.
        if artefact.exists():
            assert entry["sha256"] == _sha256(artefact)
        elif entry["name"] == "neuroshield_dnn":
            weights = MODELS_DIR / "neuroshield_dnn_weights.json"
            assert weights.exists()
            doc = json.loads(weights.read_text(encoding="utf-8"))
            assert doc["format"] == "neuroshield-light-weights"
            assert doc["data_source"] == entry["data_source"]
        else:
            # The RF baseline is not included in this source-only archive.
            assert "No model binaries are committed" in reg["note"]
        metrics = entry["metrics"]
        assert 0.0 <= metrics["accuracy"] <= 1.0
        assert metrics["n_samples"] > 0
        assert set(metrics["per_class"]) == {
            "BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"}
        # The backend recorded in the registry matches the artefact type.
        if entry["artefact"].endswith(".pkl"):
            assert entry["backend"] == "sklearn"
        if entry["artefact"].endswith(".keras"):
            assert entry["backend"] == "tensorflow"


def test_dnn_registry_backend_matches_available_artefact():
    reg = json.loads(REGISTRY.read_text(encoding="utf-8"))
    dnn = next(m for m in reg["models"] if m["name"] == "neuroshield_dnn")
    assert dnn["backend"] == "sklearn"
    assert dnn["artefact"].endswith(".pkl")
