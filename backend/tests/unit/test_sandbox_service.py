"""Sandbox service tests — Phase 5 Module B part A.

Docker is not installed in this VM, so the Docker-missing path is
exercised for real; the success paths use a mocked subprocess.
"""

import subprocess

import pytest

from app.services import sandbox_service
from app.services.sandbox_service import DockerUnavailableError, SandboxError


def _completed(stdout="", returncode=0, stderr=""):
    return subprocess.CompletedProcess(
        ["docker", "compose"], returncode, stdout, stderr
    )


def test_docker_missing_raises_503_error(monkeypatch):
    monkeypatch.setattr(sandbox_service, "is_docker_available", lambda: False)
    with pytest.raises(DockerUnavailableError, match="Docker is not installed"):
        sandbox_service.get_status()
    with pytest.raises(DockerUnavailableError):
        sandbox_service.start()
    with pytest.raises(DockerUnavailableError):
        sandbox_service.stop()
    with pytest.raises(DockerUnavailableError):
        sandbox_service.reset()


def test_status_parses_compose_ps(monkeypatch):
    monkeypatch.setattr(sandbox_service, "is_docker_available", lambda: True)
    monkeypatch.setattr(
        sandbox_service.subprocess,
        "run",
        lambda cmd, **kw: _completed(
            '{"ID":"abc","Name":"neuroshield-dvwa","State":"running","Status":"Up"}\n'
        ),
    )
    status = sandbox_service.get_status()
    assert status["docker_available"] is True
    assert status["running"] is True
    assert status["containers"][0]["Name"] == "neuroshield-dvwa"


def test_status_empty_means_not_running(monkeypatch):
    monkeypatch.setattr(sandbox_service, "is_docker_available", lambda: True)
    monkeypatch.setattr(
        sandbox_service.subprocess, "run", lambda cmd, **kw: _completed("")
    )
    status = sandbox_service.get_status()
    assert status["running"] is False
    assert status["containers"] == []


def test_start_runs_up_then_ps(monkeypatch):
    seen = []
    monkeypatch.setattr(sandbox_service, "is_docker_available", lambda: True)

    def fake_run(cmd, **kw):
        seen.append(cmd)
        if "ps" in cmd:
            return _completed('{"State":"running"}\n')
        return _completed("")

    monkeypatch.setattr(sandbox_service.subprocess, "run", fake_run)
    result = sandbox_service.start()
    assert result["action"] == "started"
    assert result["running"] is True
    assert any("up" in c for c in seen)
    assert any("ps" in c for c in seen)


def test_stop_runs_down(monkeypatch):
    seen = []
    monkeypatch.setattr(sandbox_service, "is_docker_available", lambda: True)

    def fake_run(cmd, **kw):
        seen.append(cmd)
        return _completed("")

    monkeypatch.setattr(sandbox_service.subprocess, "run", fake_run)
    result = sandbox_service.stop()
    assert result["action"] == "stopped"
    assert any("down" in c for c in seen)


def test_reset_runs_down_then_up(monkeypatch):
    seen = []
    monkeypatch.setattr(sandbox_service, "is_docker_available", lambda: True)
    monkeypatch.setattr(
        sandbox_service.subprocess,
        "run",
        lambda cmd, **kw: seen.append(cmd) or _completed(""),
    )
    result = sandbox_service.reset()
    assert result["action"] == "reset"
    assert [c for c in seen if "down" in c]
    assert [c for c in seen if "up" in c]
    assert seen.index(next(c for c in seen if "down" in c)) < seen.index(
        next(c for c in seen if "up" in c)
    )


def test_compose_failure_raises_sandbox_error(monkeypatch):
    monkeypatch.setattr(sandbox_service, "is_docker_available", lambda: True)
    monkeypatch.setattr(
        sandbox_service.subprocess,
        "run",
        lambda cmd, **kw: _completed("", returncode=1, stderr="boom"),
    )
    with pytest.raises(SandboxError, match="failed"):
        sandbox_service.start()
