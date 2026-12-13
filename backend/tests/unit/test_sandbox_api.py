"""Sandbox API tests — Phase 5 Module B part A.

The service layer is mocked: these tests prove the HTTP contract
(routes, RBAC, 503-when-Docker-missing, 502-on-compose-failure), not
Docker. Auth uses the real Phase 5 JWT flow via the conftest fixtures.

NOTE: users here are created with ``@example.com`` addresses, not the
conftest ``admin_user``/``trainee_user`` fixtures: those use ``@test.local``,
which pydantic EmailStr (via email-validator) rejects as a reserved
special-use domain, so login returns 422 for them. That is a conftest
issue owned by the auth work, not by this module.
"""

import pytest

from app.models.user import Role
from app.services import sandbox_service
from app.services.sandbox_service import DockerUnavailableError, SandboxError
from tests.conftest import auth_headers, login, make_user


@pytest.fixture(autouse=True)
def _mock_service(monkeypatch):
    monkeypatch.setattr(
        sandbox_service,
        "get_status",
        lambda: {"docker_available": True, "running": True, "containers": []},
    )
    monkeypatch.setattr(
        sandbox_service,
        "start",
        lambda: {
            "docker_available": True,
            "running": True,
            "containers": [],
            "action": "started",
        },
    )
    monkeypatch.setattr(
        sandbox_service,
        "stop",
        lambda: {
            "docker_available": True,
            "running": False,
            "containers": [],
            "action": "stopped",
        },
    )
    monkeypatch.setattr(
        sandbox_service,
        "reset",
        lambda: {
            "docker_available": True,
            "running": True,
            "containers": [],
            "action": "reset",
        },
    )


@pytest.fixture()
def admin_headers(client, db):
    user = make_user(db, "sandbox-admin@example.com", Role.ADMIN)
    return auth_headers(login(client, user.email))


@pytest.fixture()
def trainee_headers(client, db):
    user = make_user(db, "sandbox-trainee@example.com", Role.TRAINEE)
    return auth_headers(login(client, user.email))


def test_status_ok_as_admin(client, admin_headers):
    r = client.get("/api/v1/sandbox/status", headers=admin_headers)
    assert r.status_code == 200, r.text
    assert r.json()["running"] is True


def test_status_ok_as_trainee(client, trainee_headers):
    r = client.get("/api/v1/sandbox/status", headers=trainee_headers)
    assert r.status_code == 200, r.text


def test_status_requires_auth(client):
    assert client.get("/api/v1/sandbox/status").status_code == 401


def test_start_stop_reset_ok_as_admin(client, admin_headers):
    assert (
        client.post("/api/v1/sandbox/start", headers=admin_headers).json()["action"]
        == "started"
    )
    assert (
        client.post("/api/v1/sandbox/stop", headers=admin_headers).json()["action"]
        == "stopped"
    )
    assert (
        client.post("/api/v1/sandbox/reset", headers=admin_headers).json()["action"]
        == "reset"
    )


def test_start_forbidden_for_trainee(client, trainee_headers):
    r = client.post("/api/v1/sandbox/start", headers=trainee_headers)
    assert r.status_code == 403, r.text


def test_start_requires_auth(client):
    assert client.post("/api/v1/sandbox/start").status_code == 401


def test_docker_missing_returns_503(client, admin_headers, monkeypatch):
    def _missing():
        raise DockerUnavailableError("Docker is not installed")

    for name in ("get_status", "start", "stop", "reset"):
        monkeypatch.setattr(sandbox_service, name, _missing)
    assert (
        client.get("/api/v1/sandbox/status", headers=admin_headers).status_code == 503
    )
    assert (
        client.post("/api/v1/sandbox/start", headers=admin_headers).status_code == 503
    )
    assert client.post("/api/v1/sandbox/stop", headers=admin_headers).status_code == 503
    assert (
        client.post("/api/v1/sandbox/reset", headers=admin_headers).status_code == 503
    )
    r = client.get("/api/v1/sandbox/status", headers=admin_headers)
    assert "Docker unavailable" in r.json()["detail"]


def test_compose_failure_returns_502(client, admin_headers, monkeypatch):
    monkeypatch.setattr(
        sandbox_service,
        "get_status",
        lambda: (_ for _ in ()).throw(SandboxError("compose failed")),
    )
    r = client.get("/api/v1/sandbox/status", headers=admin_headers)
    assert r.status_code == 502, r.text
