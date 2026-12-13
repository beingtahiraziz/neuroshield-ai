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
service raises DockerUnavailableError and every endpoint below returns
HTTP 503 with a clear error — never a faked "started"/"running" answer.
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
    """Current sandbox state. 503 when Docker is not installed."""
    try:
        return sandbox_service.get_status()
    except DockerUnavailableError as exc:
        raise _docker_unavailable(exc) from exc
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
