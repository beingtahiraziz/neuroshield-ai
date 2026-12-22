"""GET /api/v1/score — recorded evaluation metrics from dnn_metrics.json.

The 200 assertions compare the response against the values actually
recorded in ml/models/dnn_metrics.json — never a hardcoded 1.0. If
the recorded metrics change, these tests change with them.
"""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.api.v1 import score as score_module
from app.main import app

client = TestClient(app)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_METRICS_FILE = _REPO_ROOT / "ml" / "models" / "dnn_metrics.json"


def _recorded_metrics() -> dict:
    return json.loads(_METRICS_FILE.read_text(encoding="utf-8"))


def test_score_returns_recorded_metrics():
    recorded = _recorded_metrics()
    body = client.get("/api/v1/score").json()
    assert body["model_version"] == recorded["version"]
    assert body["backend"] == recorded["backend"]
    assert body["data_source"] == recorded["data_source"] == "synthetic"
    assert body["accuracy"] == recorded["accuracy"]
    assert body["macro_f1"] == recorded["macro_f1"]
    assert body["n_samples"] == recorded["n_samples"]
    assert body["per_class"] == recorded["per_class"]
    # Honest labelling travels with the numbers.
    assert "synthetic" in body["data_source"].lower()
    assert "synthetic" in body["note"].lower()
    assert "CICIDS2017" in body["note"]


def test_score_503_when_metrics_file_absent(monkeypatch):
    monkeypatch.setattr(
        score_module,
        "_METRICS_FILE",
        _REPO_ROOT / "ml" / "models" / "no_such_file.json",
    )
    res = client.get("/api/v1/score")
    assert res.status_code == 503
    assert "no recorded evaluation metrics" in res.json()["detail"]
    # No invented numbers in the error body.
    assert "1.0" not in res.text


def test_score_is_public():
    # Model metadata, like /health: no token needed.
    res = client.get("/api/v1/score")
    assert res.status_code == 200
