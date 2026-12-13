"""Scenarios — Phase 5 integration: the training scenario library.

* ``GET /scenarios`` — seeded library (PortScan, SYNFlood-demo,
  BruteForce-demo, Benign-baseline). The library is seeded lazily on
  first list when the table is empty; each entry reports ``available``
  and an ``availability_note``. The three blocked attack types
  (SYNFlood, BruteForce, PacketInjection) are marked unavailable and
  never generate traffic — running one returns an honest ``unavailable``
  dispatch record.
* ``POST /scenarios`` — staff (admin/instructor) creates a scenario.
* ``GET /scenarios/{id}`` — one scenario.
* ``GET /scenarios/{id}/runs`` — runs of a scenario.
* ``POST /scenarios/{id}/run`` — staff launches a run. The request must
  carry the operator confirmation ``"I OWN THIS SANDBOX"`` and a target
  inside the sandbox network (default ``172.30.0.10``); the attack
  controller enforces both before any generator runs. Rate-limited
  (10/min per client).
* ``DELETE /scenarios/{id}`` — admin only.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.rate_limit import rate_limit
from app.core.rbac import require_role
from app.dependencies import get_db
from app.models.scenario import Scenario, ScenarioRun
from app.models.user import User
from app.services import scenario_service

router = APIRouter(prefix="/scenarios", tags=["scenarios"])

# Module-level dependency singletons (B008: Depends() / require_role()
# calls must not sit in parameter defaults).
_Db = Depends(get_db)
_RequireAny = Depends(require_role("admin", "instructor", "trainee"))
_RequireStaff = Depends(require_role("admin", "instructor"))
_RequireAdmin = Depends(require_role("admin"))


class ScenarioCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    attack_type: str
    intensity: int = Field(default=1, ge=1, le=10)


class ScenarioRunRequest(BaseModel):
    intensity: int | None = Field(default=None, ge=1, le=10)
    duration_seconds: int | None = Field(default=None, ge=1, le=300)
    target: str | None = None
    confirmation: str | None = None


def _get_or_404(db: Session, scenario_id: int) -> Scenario:
    scenario = db.get(Scenario, scenario_id)
    if scenario is None:
        raise HTTPException(status_code=404, detail=f"scenario {scenario_id} not found")
    return scenario


@router.get("")
def list_scenarios(
    db: Session = _Db,
    user: User = _RequireAny,
) -> dict[str, Any]:
    scenarios = scenario_service.seed_library(db)
    items = [scenario_service.scenario_to_dict(s) for s in scenarios]
    return {
        "scenarios": items,
        "items": items,
        "count": len(items),
        "total": len(items),
    }


@router.post("", status_code=201)
def create_scenario(
    payload: ScenarioCreate,
    db: Session = _Db,
    user: User = _RequireStaff,
) -> dict[str, Any]:
    if payload.attack_type not in scenario_service.KNOWN_ATTACK_TYPES:
        raise HTTPException(
            status_code=422,
            detail=f"unknown attack_type {payload.attack_type!r}; "
            f"known: {sorted(scenario_service.KNOWN_ATTACK_TYPES)}",
        )
    scenario = Scenario(
        name=payload.name,
        attack_type=payload.attack_type,
        intensity=payload.intensity,
        created_by=user.id,
    )
    db.add(scenario)
    db.commit()
    db.refresh(scenario)
    return scenario_service.scenario_to_dict(scenario)


@router.get("/{scenario_id}")
def get_scenario(
    scenario_id: int,
    db: Session = _Db,
    user: User = _RequireAny,
) -> dict[str, Any]:
    return scenario_service.scenario_to_dict(_get_or_404(db, scenario_id))


@router.get("/{scenario_id}/runs")
def list_scenario_runs(
    scenario_id: int,
    db: Session = _Db,
    user: User = _RequireAny,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    scenario = _get_or_404(db, scenario_id)
    runs = (
        db.query(ScenarioRun)
        .filter(ScenarioRun.scenario_id == scenario.id)
        .order_by(ScenarioRun.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    items = [scenario_service.run_to_dict(r) for r in runs]
    return {
        "runs": items,
        "items": items,
        "count": len(items),
        "total": db.query(ScenarioRun)
        .filter(ScenarioRun.scenario_id == scenario.id)
        .count(),
    }


@router.post("/{scenario_id}/run", dependencies=[Depends(rate_limit("attack_control"))])
def run_scenario_endpoint(
    scenario_id: int,
    payload: ScenarioRunRequest,
    db: Session = _Db,
    user: User = _RequireStaff,
) -> dict[str, Any]:
    scenario = _get_or_404(db, scenario_id)
    result = scenario_service.dispatch_run(
        db,
        scenario,
        user_id=user.id,
        target=payload.target or scenario_service.DEFAULT_TARGET,
        confirmation=payload.confirmation or "",
        intensity=payload.intensity,
        duration_s=payload.duration_seconds,
    )
    if result["error"] is not None and result["status_code"] in (403, 422, 502, 503):
        raise HTTPException(status_code=result["status_code"], detail=result["error"])
    return result["run"]


@router.delete("/{scenario_id}", status_code=204)
def delete_scenario(
    scenario_id: int,
    db: Session = _Db,
    user: User = _RequireAdmin,
) -> None:
    scenario = _get_or_404(db, scenario_id)
    db.delete(scenario)
    db.commit()
