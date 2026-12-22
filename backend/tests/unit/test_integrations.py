"""Guard external lookups and keep provider data scoped to the response."""

import io
import json

from app.api.v1 import integrations


def test_integration_status_and_access(client, monkeypatch):
    monkeypatch.delenv("ABUSEIPDB_API_KEY", raising=False)
    assert client.get("/api/v1/integrations/status").json() == {
        "abuseipdb": {"configured": False}
    }
    assert (
        client.post(
            "/api/v1/integrations/abuseipdb/check", json={"ip_address": "8.8.8.8"}
        ).status_code
        == 401
    )


def test_reputation_rejects_private_and_uses_provider(client, authed, monkeypatch):
    monkeypatch.setenv("ABUSEIPDB_API_KEY", "test-key")
    calls = []

    def fake_urlopen(request, timeout):
        calls.append((request.full_url, request.get_header("Key"), timeout))
        return io.BytesIO(
            json.dumps(
                {"data": {"abuseConfidenceScore": 12, "totalReports": 3}}
            ).encode()
        )

    monkeypatch.setattr(integrations, "urlopen", fake_urlopen)
    path = "/api/v1/integrations/abuseipdb/check"
    assert (
        client.post(path, json={"ip_address": "10.0.0.1"}, headers=authed).status_code
        == 422
    )
    assert not calls
    response = client.post(path, json={"ip_address": "8.8.8.8"}, headers=authed)
    assert response.status_code == 200
    assert response.json()["abuse_confidence_score"] == 12
    assert response.json()["total_reports"] == 3
    assert "ipAddress=8.8.8.8" in calls[0][0]
    assert calls[0][1] == "test-key"
