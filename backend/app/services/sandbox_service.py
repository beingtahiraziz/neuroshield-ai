"""Sandbox control service — Phase 5 Module B part A.

Controls the isolated Docker sandbox (``sandbox/docker-compose.sandbox.yml``)
with subprocess calls to ``docker compose``: up / down / ps / status.

Docker is NOT installed in this VM and is NOT required to import or test
this module: every public function first checks for a ``docker`` binary
and raises :class:`DockerUnavailableError` (mapped to HTTP 503 by the API)
instead of faking success. No container state is ever invented — status
comes only from ``docker compose ps`` output.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

COMPOSE_PROJECT_NAME = "neuroshield-sandbox"
DEFAULT_TIMEOUT_S = 180


class DockerUnavailableError(RuntimeError):
    """Docker (or docker compose) is not installed / not on PATH."""


class SandboxError(RuntimeError):
    """A docker compose command ran but failed (non-zero exit / timeout)."""


def compose_file_path() -> Path:
    """Resolve ``sandbox/docker-compose.sandbox.yml``.

    ``SANDBOX_COMPOSE_FILE`` wins when set; otherwise the file is located
    relative to the repository root (three levels up from this file).
    """
    env_path = os.environ.get("SANDBOX_COMPOSE_FILE")
    if env_path:
        return Path(env_path)
    return (
        Path(__file__).resolve().parents[3] / "sandbox" / "docker-compose.sandbox.yml"
    )


def is_docker_available() -> bool:
    """True only when a ``docker`` binary is on PATH."""
    return shutil.which("docker") is not None


def _require_docker() -> None:
    if not is_docker_available():
        raise DockerUnavailableError(
            "Docker is not installed (or not on PATH) on this host, so the "
            "sandbox cannot be started. Install Docker and Docker Compose, "
            "then retry. Nothing was started, stopped or faked."
        )


def _compose_base() -> list[str]:
    _require_docker()
    return ["docker", "compose", "-f", str(compose_file_path())]


def _run_compose(
    args: list[str], timeout_s: int = DEFAULT_TIMEOUT_S
) -> subprocess.CompletedProcess:
    """Run one ``docker compose`` command; raise SandboxError on failure."""
    cmd = _compose_base() + args
    try:
        # No check=True: non-zero exits are mapped to SandboxError below
        # with the command's own stderr, not a CalledProcessError.
        proc = subprocess.run(  # noqa: PLW1510 - non-zero exits map to SandboxError
            cmd, capture_output=True, text=True, timeout=timeout_s
        )
    except FileNotFoundError as exc:  # docker vanished between check and run
        raise DockerUnavailableError(
            "Docker binary disappeared while running the sandbox command."
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise SandboxError(
            f"docker compose {' '.join(args)} timed out after {timeout_s}s"
        ) from exc
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()[:500]
        raise SandboxError(
            f"docker compose {' '.join(args)} failed (exit {proc.returncode}): {detail}"
        )
    return proc


def get_status() -> dict:
    """Current sandbox state, from ``docker compose ps`` only.

    Returns ``{"docker_available": True, "running": bool, "containers": [...]}``
    where each container entry is the parsed JSON line from ``ps --format json``.
    Raises DockerUnavailableError when Docker is missing.
    """
    _require_docker()
    proc = _run_compose(["ps", "--format", "json"])
    containers: list[dict] = []
    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            containers.append(json.loads(line))
        except json.JSONDecodeError:
            containers.append({"raw": line})
    running = any(
        str(c.get("State", "")).lower() in ("running", "up")
        or str(c.get("Status", "")).lower().startswith("up")
        for c in containers
    )
    return {"docker_available": True, "running": running, "containers": containers}


def start() -> dict:
    """Bring the sandbox up (``docker compose up -d``) and return its status."""
    _run_compose(["up", "-d"])
    status = get_status()
    status["action"] = "started"
    return status


def stop() -> dict:
    """Tear the sandbox down (``docker compose down``) and return its status."""
    _run_compose(["down"])
    status = get_status()
    status["action"] = "stopped"
    return status


def reset() -> dict:
    """Recreate the sandbox from scratch: ``down`` then ``up -d``."""
    _run_compose(["down"])
    _run_compose(["up", "-d"])
    status = get_status()
    status["action"] = "reset"
    return status
