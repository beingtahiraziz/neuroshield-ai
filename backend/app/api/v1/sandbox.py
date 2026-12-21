"""Sandbox control API — Phase 5 Module B part A.

GET  /api/v1/sandbox/status   current sandbox state (docker compose ps)
POST /api/v1/sandbox/start    docker compose up -d
POST /api/v1/sandbox/stop     docker compose down
POST /api/v1/sandbox/reset    docker compose down + up -d

Auth/RBAC: wired to the real Phase 5 auth — ``require_role`` from
``app.core.rbac`` (JWT via ``app.dependencies.get_current_user``).
There is NO placeholder fallback: if the RBAC module cannot be
imported, this module fails loudly at import time instead of serving
unauthenticated sandbox control. Sandbox control (start/stop/reset) is
staff-only (admin, instructor) and rate-limited (10/min per client);
status is readable by any authenticated role.

Docker: Docker is NOT installed in this VM. When Docker is missing the
service raises DockerUnavailableError. GET /status answers that as
HTTP 200 with an honest unavailable state (``status: "error"``,
``docker_available: false``) — the dashboard polls status on every
page, so a 503 there logged a console error on every dashboard load
for an expected state. Start/stop/reset are actions that cannot run
without Docker, so they still return HTTP 503 — never a faked
"started"/"running" answer.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.core.rate_limit import rate_limit
from app.core.rbac import require_role
from app.services import sandbox_service
from app.services.sandbox_service import DockerUnavailableError, SandboxError

logger = logging.getLogger("neuroshield_ai.sandbox")

router = APIRouter(prefix="/sandbox", tags=["sandbox"])

# Real Phase 5 RBAC — no placeholder fallback (see module docstring).
AUTH_PLACEHOLDER_ACTIVE = False

# Sandbox control is an operator action: staff only. Status is readable
# by any authenticated role (trainees are read-only participants).
REQUIRE_STAFF = require_role("admin", "instructor")
REQUIRE_ANY_ROLE = require_role("admin", "instructor", "trainee")


def _docker_unavailable(exc: DockerUnavailableError) -> HTTPException:
    return HTTPException(status_code=503, detail=f"Docker unavailable: {exc}")


@router.get("/status", dependencies=[Depends(REQUIRE_ANY_ROLE)])
def sandbox_status() -> dict:
    """Current sandbox state. Always HTTP 200 for an authenticated
    caller: a missing Docker is an expected, honest state, reported as
    ``{"status": "error", "detail": "Docker unavailable: ...",
    "docker_available": false, "running": false}`` — the same shape
    /health already reports — instead of a 503 that logged a console
    error on every dashboard page load. The success body carries the
    frontend's ``status`` field (``"running"`` / ``"stopped"``) plus
    the raw ``running`` / ``containers`` fields, so consumers never
    see an undefined status."""
    try:
        result = sandbox_service.get_status()
        return {
            "status": "running" if result.get("running") else "stopped",
            "docker_available": True,
            "running": result.get("running", False),
            "containers": result.get("containers", []),
        }
    except DockerUnavailableError as exc:
        return {
            "status": "error",
            "detail": f"Docker unavailable: {exc}",
            "docker_available": False,
            "running": False,
        }
    except SandboxError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/start",
    dependencies=[Depends(REQUIRE_STAFF), Depends(rate_limit("attack_control"))],
)
def sandbox_start() -> dict:
    """Start the sandbox (docker compose up -d). 503 when Docker is missing."""
    try:
        return sandbox_service.start()
    except DockerUnavailableError as exc:
        raise _docker_unavailable(exc) from exc
    except SandboxError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/stop",
    dependencies=[Depends(REQUIRE_STAFF), Depends(rate_limit("attack_control"))],
)
def sandbox_stop() -> dict:
    """Stop the sandbox (docker compose down). 503 when Docker is missing."""
    try:
        return sandbox_service.stop()
    except DockerUnavailableError as exc:
        raise _docker_unavailable(exc) from exc
    except SandboxError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/reset",
    dependencies=[Depends(REQUIRE_STAFF), Depends(rate_limit("attack_control"))],
)
def sandbox_reset() -> dict:
    """Recreate the sandbox (docker compose down, then up -d)."""
    try:
        return sandbox_service.reset()
    except DockerUnavailableError as exc:
        raise _docker_unavailable(exc) from exc
    except SandboxError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
