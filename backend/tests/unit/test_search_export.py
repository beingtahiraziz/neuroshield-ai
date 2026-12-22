"""Phase 5 integration: flows/alerts search, filter, pagination, CSV
export, and explainability wired into POST /flows/score.
"""

import pytest

from app.services import detection_service


@pytest.fixture()
def scored(
    client, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    """Score one BENIGN, one PortScan and one SYNFlood flow (alert on)."""
    monkeypatch.setattr(detection_service, "ALERT_CONFIDENCE_THRESHOLD", 0.5)
    out = {}
    out["benign"] = client.post(
        "/api/v1/flows/score", json={"features": score_row("BENIGN")}, headers=authed
    ).json()
    out["portscan"] = client.post(
        "/api/v1/flows/score",
        json={
            "features": score_row("PortScan"),
            "dst_port": 22,
            "src_ip": "172.30.0.5",
            "dst_ip": "172.30.0.10",
        },
        headers=authed,
    ).json()
    out["syn"] = client.post(
        "/api/v1/flows/score",
        json={
            "features": score_row("SYNFlood"),
            "dst_port": 80,
            "src_ip": "172.30.0.5",
            "dst_ip": "172.30.0.10",
        },
        headers=authed,
    ).json()
    return out


def test_flows_filter_by_verdict_and_class(client, scored):
    assert client.get("/api/v1/flows?verdict=attack").json()["total"] == 2
    assert client.get("/api/v1/flows?verdict=benign").json()["total"] == 1
    body = client.get("/api/v1/flows?predicted_class=PortScan").json()
    assert body["total"] == 1
    assert body["flows"][0]["predicted_class"] == "PortScan"
    # `class` is accepted as an alias for predicted_class.
    assert client.get("/api/v1/flows?class=SYNFlood").json()["total"] == 1


def test_flows_filter_by_port_and_search(client, scored):
    assert client.get("/api/v1/flows?dst_port=22").json()["total"] == 1
    assert client.get("/api/v1/flows?dst_port=80").json()["total"] == 1
    assert client.get("/api/v1/flows?search=172.30.0.5").json()["total"] == 2
    assert client.get("/api/v1/flows?search=portscan").json()["total"] == 1


def test_flows_pagination(client, scored):
    body = client.get("/api/v1/flows?limit=1&offset=1").json()
    assert body["total"] == 3
    assert body["count"] == 1
    assert body["limit"] == 1 and body["offset"] == 1
    # Envelope carries both conventions (backend + dashboard client).
    assert len(body["items"]) == 1 and len(body["flows"]) == 1


def test_flows_csv_export(client, scored):
    r = client.get("/api/v1/flows/export")
    assert r.status_code == 200
    assert "text/csv" in r.headers["content-type"]
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("flow_id,scored_at,src_ip")
    assert len(lines) == 4  # header + 3 flows
    assert "SYNFlood" in r.text
    filtered = client.get("/api/v1/flows/export?verdict=attack").text
    assert len(filtered.strip().splitlines()) == 3  # header + 2 attacks


def test_alerts_filter_and_csv_export(client, scored):
    assert client.get("/api/v1/alerts").json()["total"] == 2
    assert client.get("/api/v1/alerts?status=new").json()["total"] == 2
    assert client.get("/api/v1/alerts?status=resolved").json()["total"] == 0
    assert client.get("/api/v1/alerts?severity=critical").json()["total"] == 1
    assert client.get("/api/v1/alerts?predicted_class=PortScan").json()["total"] == 1
    assert client.get("/api/v1/alerts?search=synflood").json()["total"] == 1
    page = client.get("/api/v1/alerts?limit=1&offset=1").json()
    assert page["total"] == 2 and page["count"] == 1
    r = client.get("/api/v1/alerts/export")
    assert r.status_code == 200 and "text/csv" in r.headers["content-type"]
    assert len(r.text.strip().splitlines()) == 3  # header + 2 alerts


def test_score_response_includes_explanation(client, scored):
    expl = scored["syn"]["explanation"]
    assert expl is not None
    assert expl["method"] is not None
    assert "MLP" in expl["method"] or "light engine" in expl["method"]
    top = expl["top_features"]
    assert len(top) == 5
    for feat in top:
        assert {
            "key",
            "name",
            "raw_value",
            "scaled_value",
            "contribution",
            "share",
        } <= set(feat)
        assert 0.0 <= feat["share"] <= 1.0
    # The explanation is stored with the flow, so GET returns it too.
    flow_id = scored["syn"]["flow_id"]
    got = client.get(f"/api/v1/flows/{flow_id}").json()
    assert got["explanation"]["top_features"] == top


def test_score_still_succeeds_with_honest_empty_explanation(
    client, authed, score_row, clean_detection_state, model_available, monkeypatch
):
    """If explainability itself fails, scoring still returns 200 with an
    explicitly empty explanation — never invented features."""
    from ml.inference.light_engine import LightDetectionEngine

    # CI trains a sklearn pickle before running tests, while source archives
    # only ship the light weights. Select the engine this test patches in both
    # environments so it exercises the same failure path.
    monkeypatch.setenv("NEUROSHIELD_LIGHT_ENGINE", "1")
    monkeypatch.setattr(
        LightDetectionEngine,
        "explain",
        lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")),
    )
    r = client.post(
        "/api/v1/flows/score", json={"features": score_row("BENIGN")}, headers=authed
    )
    assert r.status_code == 200
    expl = r.json()["explanation"]
    assert expl["top_features"] == []
    assert expl["method"] is None
