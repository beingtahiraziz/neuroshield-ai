"""Phase 4 smoke test: unimplemented v1 modules return 501, not fake data.

NOTE: /api/v1/sandbox is no longer in this list — the sandbox module was
implemented in Phase 5 Module B part A (GET /api/v1/sandbox/status,
POST /start|stop|reset). Its contract is covered by
backend/tests/unit/test_sandbox_api.py. The bare GET /api/v1/sandbox
route no longer exists.
"""
from fastapi.testclient import TestClient
from app.main import app
client = TestClient(app)
def test_unimplemented_modules_return_501():
    for path in ("/api/v1/flows", "/api/v1/alerts", "/api/v1/scenarios"):
        r = client.get(path)
        assert r.status_code == 501, path
        assert r.json()["status"] == "not_implemented"
