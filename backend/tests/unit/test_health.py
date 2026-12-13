"""Phase 4 smoke test: /health must return ok."""
from fastapi.testclient import TestClient
from app.main import app
client = TestClient(app)
def test_health_root():
    assert client.get("/health").json() == {"status": "ok", "service": "neuroshield-ai"}
def test_health_v1():
    assert client.get("/api/v1/health").json()["status"] == "ok"
