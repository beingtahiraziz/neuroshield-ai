"""Tests for POST /api/v1/flows/score, GET /flows, and detection alerts.

The model under test is the real sklearn MLP trained on SYNTHETIC data.
When its pickle is not bundled, the exact exported weights JSON is used by
the pure-Python inference engine. Alert-threshold tests use a monkeypatched
threshold so they do not depend on one row's measured confidence.
"""

from ml.inference.engine import DetectionEngine

from app.models.alert import Alert
from app.models.flow import Flow
from app.services import detection_service


def test_score_benign_flow(
    client, authed, score_row, clean_detection_state, model_available
):
    r = client.post(
        "/api/v1/flows/score",
        json={"features": score_row("BENIGN")},
        headers=authed,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["predicted_class"] == "BENIGN"
    assert body["verdict"] == "BENIGN"
    assert 0.0 <= body["confidence"] <= 1.0
    assert body["alert"] is None
    assert body["data_source"] == "synthetic"
    assert body["flow_id"]


def test_score_attack_flow_creates_alert_above_threshold(
    client, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.5)
    r = client.post(
        "/api/v1/flows/score",
        json={"features": score_row("SYNFlood")},
        headers=authed,
    )
    assert r.status_code == 200
    body = r.json()
    assert body["verdict"] == "ATTACK"
    assert body["confidence"] >= 0.5
    alert = body["alert"]
    assert alert is not None
    assert alert["predicted_class"] == body["predicted_class"]
    assert alert["status"] == "new"
    assert alert["severity"] in ("critical", "high", "medium")

    listed = client.get("/api/v1/alerts").json()
    assert listed["count"] == 1
    assert listed["alerts"][0]["alert_id"] == alert["alert_id"]
    got = client.get(f"/api/v1/alerts/{alert['alert_id']}")
    assert got.status_code == 200
    assert got.json()["flow_id"] == body["flow_id"]


def test_no_alert_when_confidence_below_threshold(
    client, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.99)
    r = client.post(
        "/api/v1/flows/score",
        json={"features": score_row("SYNFlood")},
        headers=authed,
    )
    assert r.status_code == 200
    assert r.json()["alert"] is None
    assert client.get("/api/v1/alerts").json()["count"] == 0


def test_default_alert_threshold_is_0_8():
    assert detection_service.ALERT_CONFIDENCE_THRESHOLD == 0.8


def test_score_rejects_wrong_feature_count(client, authed, clean_detection_state):
    r = client.post(
        "/api/v1/flows/score", json={"features": [0.0] * 77}, headers=authed
    )
    assert r.status_code == 422
    r = client.post("/api/v1/flows/score", json={}, headers=authed)
    assert r.status_code == 422


def test_score_requires_auth(client, authed, score_row, clean_detection_state):
    """F-2 (review 2026-12-21): scoring writes flows/alerts, so an
    unauthenticated call is 401 and nothing is persisted."""
    r = client.post("/api/v1/flows/score", json={"features": score_row("BENIGN")})
    assert r.status_code == 401
    assert client.get("/api/v1/flows").json()["total"] == 0
    r = client.post(
        "/api/v1/flows/score",
        json={"features": score_row("BENIGN")},
        headers=authed,
    )
    assert r.status_code == 200
    assert client.get("/api/v1/flows").json()["total"] == 1


def test_score_returns_503_when_no_model(
    client, authed, clean_detection_state, tmp_path, monkeypatch
):
    """Missing model -> 503 with a clear error, never a fake verdict."""
    monkeypatch.setattr(
        detection_service,
        "DetectionEngine",
        lambda *a, **k: DetectionEngine(model_dir=tmp_path),
    )
    r = client.post(
        "/api/v1/flows/score", json={"features": [0.0] * 78}, headers=authed
    )
    assert r.status_code == 503
    assert "model unavailable" in r.json()["detail"]


def test_list_and_get_scored_flows(
    client, authed, score_row, clean_detection_state, model_available
):
    posted = client.post(
        "/api/v1/flows/score",
        json={"features": score_row("PortScan"), "flow_id": "test-flow-1"},
        headers=authed,
    )
    assert posted.status_code == 200
    listed = client.get("/api/v1/flows").json()
    assert listed["count"] == 1
    assert listed["flows"][0]["flow_id"] == "test-flow-1"
    got = client.get("/api/v1/flows/test-flow-1")
    assert got.status_code == 200
    assert got.json()["predicted_class"] == "PortScan"
    assert client.get("/api/v1/flows/no-such-flow").status_code == 404


def test_score_persists_flow_and_alert_to_db(
    client, db, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    """Scored flows and alerts land in the DB (in-memory SQLite in tests)."""
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.5)
    body = client.post(
        "/api/v1/flows/score",
        json={
            "features": score_row("SYNFlood"),
            "src_ip": "10.0.0.1",
            "dst_ip": "10.0.0.2",
            "dst_port": 80,
        },
        headers=authed,
    ).json()
    assert body["persisted"] is True
    assert body["db_flow_id"] is not None
    flows = db.query(Flow).all()
    assert len(flows) == 1
    assert flows[0].predicted_class == "SYNFlood"
    assert flows[0].src_ip == "10.0.0.1"
    assert flows[0].dst_port == 80
    assert flows[0].raw_features is not None
    assert len(flows[0].raw_features) == 78
    alerts = db.query(Alert).all()
    assert len(alerts) == 1
    assert alerts[0].flow_id == flows[0].id
    assert alerts[0].severity.value == "critical"
    assert alerts[0].status.value == "new"


def test_score_still_succeeds_when_db_persist_fails(
    client, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    """A dead DB must not lose the verdict: 200 + in-memory record.

    The broken session stands in for the persistence DB only: auth
    still needs a user, so ``get_current_user`` is overridden with a
    stub admin (the score endpoint requires auth since F-2) while
    ``get_db`` stays broken.
    """
    from app.dependencies import get_current_user, get_db
    from app.main import app
    from app.models.user import Role, User

    class BrokenSession:
        def add(self, *a, **k):
            raise RuntimeError("boom")

        def commit(self, *a, **k):
            raise RuntimeError("boom")

        def rollback(self, *a, **k):
            pass

        def refresh(self, *a, **k):
            pass

    app.dependency_overrides[get_db] = lambda: BrokenSession()
    app.dependency_overrides[get_current_user] = lambda: User(
        id=1, email="admin@example.com", role=Role.ADMIN
    )
    try:
        r = client.post(
            "/api/v1/flows/score",
            json={"features": score_row("BENIGN")},
            headers=authed,
        )
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_current_user, None)
    assert r.status_code == 200
    assert r.json()["persisted"] is False
    assert r.json()["predicted_class"] == "BENIGN"


def test_triage_alert(
    client, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.5)
    body = client.post(
        "/api/v1/flows/score",
        json={"features": score_row("BruteForce")},
        headers=authed,
    ).json()
    alert_id = body["alert"]["alert_id"]
    # F-1 (review 2026-12-21): triage without a token is 401 and the
    # alert stays untouched.
    unauth = client.post(
        f"/api/v1/alerts/{alert_id}/triage",
        json={"status": "resolved"},
    )
    assert unauth.status_code == 401
    assert client.get(f"/api/v1/alerts/{alert_id}").json()["status"] == "new"
    triaged = client.post(
        f"/api/v1/alerts/{alert_id}/triage",
        json={"status": "triaged", "notes": "looking into it", "triaged_by": "tester"},
        headers=authed,
    )
    assert triaged.status_code == 200
    assert triaged.json()["status"] == "triaged"
    assert triaged.json()["notes"] == "looking into it"
    bad = client.post(
        f"/api/v1/alerts/{alert_id}/triage",
        json={"status": "nope"},
        headers=authed,
    )
    assert bad.status_code == 422
    assert (
        client.post(
            "/api/v1/alerts/no-such-id/triage",
            json={"status": "resolved"},
            headers=authed,
        ).status_code
        == 404
    )
