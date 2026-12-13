"""Phase 5 integration: /health reports DB, model, sandbox and uptime."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_root_reports_subsystems():
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["service"] == "neuroshield-ai"
    assert body["db"]["status"] in ("ok", "error")
    assert body["db"]["scheme"] in ("sqlite", "postgresql")
    # No credentials ever leak into the health document.
    assert "password" not in str(body).lower()
    assert body["model"]["artefacts_present"] is True
    assert body["model"]["backend"] == "sklearn"
    assert body["model"]["data_source"] == "synthetic"
    # Docker availability depends on the machine: False in this VM, True
    # on GitHub runners. What matters is honesty — it must be a boolean,
    # and no sandbox may report as running when none was started.
    assert isinstance(body["sandbox"]["docker_available"], bool)
    assert body["sandbox"]["running"] is False
    assert body["uptime_seconds"] >= 0


def test_health_v1():
    body = client.get("/api/v1/health").json()
    assert body["status"] == "ok"
    assert "db" in body and "model" in body and "sandbox" in body
    assert "uptime_seconds" in body


def test_health_root_and_v1_agree():
    assert (
        client.get("/health").json()["status"]
        == client.get("/api/v1/health").json()["status"]
        == "ok"
    )
