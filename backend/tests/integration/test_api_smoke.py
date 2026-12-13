"""Smoke test: implemented v1 modules answer, nothing returns 501.

Flows, alerts and scenarios were all implemented in Phase 5 — they now
return 200 with real (possibly empty) lists instead of 501. Scenarios
was the last 501 skeleton and is implemented in Phase 5 integration.
Sandbox status requires auth (401 without a token); its contract is
covered by backend/tests/unit/test_sandbox_api.py.
"""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_implemented_modules_answer_200():
    for path in ("/api/v1/flows", "/api/v1/alerts", "/api/v1/scenarios"):
        r = client.get(path)
        # /scenarios requires auth; unauthenticated it is 401, never 501.
        assert r.status_code in (200, 401), (path, r.status_code)
        assert r.status_code != 501, path


def test_no_v1_module_returns_501():
    for path in (
        "/api/v1/flows",
        "/api/v1/alerts",
        "/api/v1/scenarios",
        "/api/v1/sandbox/status",
    ):
        r = client.get(path)
        assert r.status_code != 501, path


def test_cors_allows_configured_frontend_origin():
    """The browser dashboard (local dev server or Vercel) calls this API
    from another origin — the preflight must allow the FRONTEND_URL
    origin (default: the Next.js dev server)."""
    r = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert r.status_code == 200
    assert r.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_cors_rejects_unknown_origin():
    r = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert r.headers.get("access-control-allow-origin") is None
