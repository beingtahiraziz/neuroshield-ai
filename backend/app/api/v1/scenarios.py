"""Scenarios: create / run training scenarios — Phase 4 skeleton: returns HTTP 501 until Phase 5."""
from fastapi import APIRouter
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/scenarios", tags=["scenarios"])

@router.get("")
def _skeleton() -> JSONResponse:
    return JSONResponse(status_code=501, content={"status": "not_implemented", "phase": "Phase 5", "module": "scenarios"})
