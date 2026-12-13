"""Tests for POST /api/v1/flows/score, GET /flows, and detection alerts.

The model under test is the real one trained on SYNTHETIC data
(ml/models/neuroshield_dnn.pkl); verdicts asserted here are the model's
actual outputs, not fixtures. Alert-threshold tests use a monkeypatched
threshold so they do not depend on one row's measured confidence.
"""
import pytest

from app.services import detection_service
from conftest import row_features
from ml.inference.engine import DetectionEngine


def test_score_benign_flow(client, synthetic_rows, clean_detection_state, model_available):
    rows, keys = synthetic_rows
    r = client.post("/api/v1/flows/score",
                    json={"features": row_features(rows, keys, "BENIGN")})
    assert r.status_code == 200
    body = r.json()
    assert body["predicted_class"] == "BENIGN"
    assert body["verdict"] == "BENIGN"
    assert 0.0 <= body["confidence"] <= 1.0
    assert body["alert"] is None
    assert body["data_source"] == "synthetic"
    assert body["flow_id"]


def test_score_attack_flow_creates_alert_above_threshold(
        client, synthetic_rows, clean_detection_state, model_available, monkeypatch):
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.5)
    rows, keys = synthetic_rows
    r = client.post("/api/v1/flows/score",
                    json={"features": row_features(rows, keys, "SYNFlood")})
    assert r.status_code == 200
    body = r.json()
    assert body["verdict"] == "ATTACK"
    assert body["confidence"] >= 0.5
    alert = body["alert"]
    assert alert is not None
    assert alert["predicted_class"] == body["predicted_class"]
    assert alert["status"] == "open"
    assert alert["severity"] in ("critical", "high", "medium")

    listed = client.get("/api/v1/alerts").json()
    assert listed["count"] == 1
    assert listed["alerts"][0]["alert_id"] == alert["alert_id"]
    got = client.get(f"/api/v1/alerts/{alert['alert_id']}")
    assert got.status_code == 200
    assert got.json()["flow_id"] == body["flow_id"]


def test_no_alert_when_confidence_below_threshold(
        client, synthetic_rows, clean_detection_state, model_available, monkeypatch):
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.99)
    rows, keys = synthetic_rows
    r = client.post("/api/v1/flows/score",
                    json={"features": row_features(rows, keys, "SYNFlood")})
    assert r.status_code == 200
    assert r.json()["alert"] is None
    assert client.get("/api/v1/alerts").json()["count"] == 0


def test_default_alert_threshold_is_0_8():
    assert detection_service.ALERT_CONFIDENCE_THRESHOLD == 0.8


def test_score_rejects_wrong_feature_count(client, clean_detection_state):
    r = client.post("/api/v1/flows/score", json={"features": [0.0] * 77})
    assert r.status_code == 422
    r = client.post("/api/v1/flows/score", json={})
    assert r.status_code == 422


def test_score_returns_503_when_no_model(client, clean_detection_state, tmp_path, monkeypatch):
    """Missing model -> 503 with a clear error, never a fake verdict."""
    monkeypatch.setattr(detection_service, "DetectionEngine",
                        lambda *a, **k: DetectionEngine(model_dir=tmp_path))
    r = client.post("/api/v1/flows/score", json={"features": [0.0] * 78})
    assert r.status_code == 503
    assert "model unavailable" in r.json()["detail"]


def test_list_and_get_scored_flows(client, synthetic_rows, clean_detection_state, model_available):
    rows, keys = synthetic_rows
    posted = client.post("/api/v1/flows/score",
                         json={"features": row_features(rows, keys, "PortScan"),
                               "flow_id": "test-flow-1"})
    assert posted.status_code == 200
    listed = client.get("/api/v1/flows").json()
    assert listed["count"] == 1
    assert listed["flows"][0]["flow_id"] == "test-flow-1"
    got = client.get("/api/v1/flows/test-flow-1")
    assert got.status_code == 200
    assert got.json()["predicted_class"] == "PortScan"
    assert client.get("/api/v1/flows/no-such-flow").status_code == 404


def test_triage_alert(client, synthetic_rows, clean_detection_state, model_available, monkeypatch):
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.5)
    rows, keys = synthetic_rows
    body = client.post("/api/v1/flows/score",
                       json={"features": row_features(rows, keys, "BruteForce")}).json()
    alert_id = body["alert"]["alert_id"]
    triaged = client.post(f"/api/v1/alerts/{alert_id}/triage",
                          json={"status": "investigating", "notes": "looking into it",
                                "triaged_by": "tester"})
    assert triaged.status_code == 200
    assert triaged.json()["status"] == "investigating"
    assert triaged.json()["notes"] == "looking into it"
    bad = client.post(f"/api/v1/alerts/{alert_id}/triage", json={"status": "nope"})
    assert bad.status_code == 422
    assert client.post("/api/v1/alerts/no-such-id/triage",
                       json={"status": "resolved"}).status_code == 404
