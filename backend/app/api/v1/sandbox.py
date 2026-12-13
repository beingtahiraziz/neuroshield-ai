"""Sandbox control API — Phase 5 Module B part A.

GET  /api/v1/sandbox/status   current sandbox state (docker compose ps)
POST /api/v1/sandbox/start    docker compose up -d
POST /api/v1/sandbox/stop     docker compose down
POST /api/v1/sandbox/reset    docker compose down + up -d

Auth/RBAC: wired to the real Phase 5 auth — ``require_role`` from
``app.core.rbac`` (JWT via ``app.dependencies.get_current_user``).
Sandbox control (start/stop/reset) is staff-only (admin, instructor);
status is readable by any authenticated role. The import is defensive:
if the auth module ever disappears, the router falls back to the
clearly-marked ``_placeholder_sandbox_auth`` (NO check) and sets
``AUTH_PLACEHOLDER_ACTIVE = True`` instead of failing to import — but
that fallback must never be relied on in a deployed environment.

Docker: Docker is NOT installed in this VM. When Docker is missing the
service raises DockerUnavailableError and every endpoint below returns
HTTP 503 with a clear error — never a faked "started"/"running" answer.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.services import sandbox_service
from app.services.sandbox_service import DockerUnavailableError, SandboxError

logger = logging.getLogger("neuroshield_ai.sandbox")

router = APIRouter(prefix="/sandbox", tags=["sandbox"])

# --- Auth dependency: real Phase 5 RBAC, defensive import ---
try:
    from app.core.rbac import require_role as _real_require_role
except ImportError:  # auth module missing — placeholder, never for production
    _real_require_role = None


def _placeholder_sandbox_auth() -> None:
    """PLACEHOLDER auth — performs NO authentication or role check.

    Used only when the real RBAC module cannot be imported. See the
    module docstring: do not treat this as real access control.
    """
    logger.warning(
        "sandbox endpoint called without real auth "
        "(placeholder dependency — restore app.core.rbac)"
    )
    return None


def _placeholder_require_role(*roles: str):  # type: ignore[no-untyped-def]
    def _check() -> None:
        return _placeholder_sandbox_auth()
    return _check


if _real_require_role is not None:
    require_role = _real_require_role
    AUTH_PLACEHOLDER_ACTIVE = False
else:  # pragma: no cover - fallback path, only when auth is absent
    require_role = _placeholder_require_role  # type: ignore[assignment]
    AUTH_PLACEHOLDER_ACTIVE = True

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


@router.post("/start", dependencies=[Depends(REQUIRE_STAFF)])
def sandbox_start() -> dict:
    """Start the sandbox (docker compose up -d). 503 when Docker is missing."""
    try:
        return sandbox_service.start()
    except DockerUnavailableError as exc:
        raise _docker_unavailable(exc) from exc
    except SandboxError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/stop", dependencies=[Depends(REQUIRE_STAFF)])
def sandbox_stop() -> dict:
    """Stop the sandbox (docker compose down). 503 when Docker is missing."""
    try:
        return sandbox_service.stop()
    except DockerUnavailableError as exc:
        raise _docker_unavailable(exc) from exc
    except SandboxError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/reset", dependencies=[Depends(REQUIRE_STAFF)])
def sandbox_reset() -> dict:
    """Recreate the sandbox (docker compose down, then up -d)."""
    try:
        return sandbox_service.reset()
    except DockerUnavailableError as exc:
        raise _docker_unavailable(exc) from exc
    except SandboxError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
