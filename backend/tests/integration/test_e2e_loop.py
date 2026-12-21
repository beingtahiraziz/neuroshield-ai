"""End-to-end attack-to-alert loop (TestClient, in-memory SQLite).

Synthetic flow -> POST /flows/score -> verdict -> WebSocket broadcast
-> Alert persisted in the DB. Docker-dependent steps are NOT covered
here: they are outstanding for Tahir's machine (see docs/testing.md).
"""

from app.models.alert import Alert
from app.models.flow import Flow
from app.services import detection_service


def test_attack_to_alert_loop(
    client, db, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.5)
    with client.websocket_connect("/ws/live") as ws:
        ws.send_text('{"type": "ping"}')
        assert ws.receive_json() == {"type": "pong"}

        body = client.post(
            "/api/v1/flows/score",
            json={
                "features": score_row("SYNFlood"),
                "src_ip": "172.30.0.5",
                "dst_ip": "172.30.0.10",
                "dst_port": 80,
            },
            headers=authed,
        ).json()
        assert body["verdict"] == "ATTACK"
        assert body["predicted_class"] == "SYNFlood"
        assert body["alert"] is not None
        assert body["persisted"] is True
        assert body["db_flow_id"] is not None
        assert body["explanation"]["top_features"]

        msg = ws.receive_json()
        assert msg["type"] == "verdict"
        assert msg["flow_id"] == body["flow_id"]
        assert msg["verdict"] == "ATTACK"
        assert msg["alert"]["alert_id"] == body["alert"]["alert_id"]
        # Dashboard-shaped copy: id / captured_at / lowercase verdict.
        assert msg["flow"]["id"] == body["flow_id"]
        assert msg["flow"]["verdict"] == "attack"
        assert msg["flow"]["predicted_class"] == "SYNFlood"

    # Alert persisted in the DB and listed by the API.
    assert db.query(Flow).count() == 1
    assert db.query(Alert).count() == 1
    listed = client.get("/api/v1/alerts").json()
    assert listed["total"] == 1
    assert listed["alerts"][0]["alert_id"] == body["alert"]["alert_id"]
    assert client.get("/api/v1/flows").json()["total"] == 1


def test_benign_flow_produces_no_alert(
    client, db, authed, score_row, clean_detection_state, model_available
):
    body = client.post(
        "/api/v1/flows/score",
        json={"features": score_row("BENIGN")},
        headers=authed,
    ).json()
    assert body["verdict"] == "BENIGN"
    assert body["alert"] is None
    assert db.query(Alert).count() == 0
    assert client.get("/api/v1/alerts").json()["total"] == 0
