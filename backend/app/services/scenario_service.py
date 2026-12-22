"""Scenario service — Phase 5 integration: the seeded scenario library
plus run dispatch through the attack controller.

Seeded library (created lazily on first list, and only when the table is
empty — never duplicated):

* ``PortScan`` — Nmap SYN probe. AVAILABLE (runs ``nmap`` via the
  attack-generator controller; fails honestly when Nmap is missing).
* ``SYNFlood-demo`` — BLOCKED by the safety flag: the generator was
  never implemented and must never generate traffic. Dispatch returns a
  run record with status ``"unavailable"`` and no packets are sent.
* ``BruteForce-demo`` — BLOCKED, same treatment.
* ``Benign-baseline`` — benign HTTP/DNS background traffic. AVAILABLE.

``PacketInjection`` is likewise blocked at the controller level (it is
not in the seeded library, but a scenario created with that attack type
is still reported unavailable, never run).

Safety: every run is dispatched through
``attack_generator.controller.run_attack``, which enforces the sandbox
target gate (``172.30.0.0/24``) and the operator confirmation
(``"I OWN THIS SANDBOX"``) before any generator runs. This service never
bypasses those checks.
"""

from __future__ import annotations

import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

_REPO_ROOT = Path(__file__).resolve().parents[3]
_ATTACK_GEN_DIR = _REPO_ROOT / "attack-generator"
if str(_ATTACK_GEN_DIR) not in sys.path:
    sys.path.insert(0, str(_ATTACK_GEN_DIR))

OPERATOR_CONFIRMATION = "I OWN THIS SANDBOX"
DEFAULT_TARGET = "172.30.0.10"  # DVWA host inside the sandbox network

SEED_SCENARIOS: list[dict[str, Any]] = [
    {"name": "PortScan — Nmap SYN probe", "attack_type": "PortScan", "intensity": 1},
    {
        "name": "SYNFlood demo (blocked — generator not implemented)",
        "attack_type": "SYNFlood",
        "intensity": 1,
    },
    {
        "name": "BruteForce demo (blocked — generator not implemented)",
        "attack_type": "BruteForce",
        "intensity": 1,
    },
    {"name": "Benign baseline traffic", "attack_type": "Benign", "intensity": 1},
]

ATTACK_TYPE_TO_CONTROLLER: dict[str, str] = {
    "PortScan": "port_scan",
    "SYNFlood": "syn_flood",
    "BruteForce": "brute_force",
    "Benign": "benign_traffic",
    "PacketInjection": "packet_injection",
}

# Blocked by the safety flag: these generators were never implemented
# and must never generate traffic in any form.
BLOCKED_ATTACK_TYPES = frozenset({"SYNFlood", "BruteForce", "PacketInjection"})

KNOWN_ATTACK_TYPES = frozenset(ATTACK_TYPE_TO_CONTROLLER)


def is_available(attack_type: str) -> bool:
    """False for the three blocked attack types, True otherwise."""
    return attack_type not in BLOCKED_ATTACK_TYPES


def availability_note(attack_type: str) -> str:
    if attack_type in BLOCKED_ATTACK_TYPES:
        return (
            f"{attack_type} has a bounded sandbox generator, but API container "
            "execution is not connected. Runs report status 'unavailable' "
            "and generate no traffic."
        )
    return "Available: dispatches through the attack controller (sandbox-gated)."


def scenario_to_dict(scenario) -> dict[str, Any]:
    """Serialise a Scenario row, including availability info."""
    return {
        "id": scenario.id,
        "name": scenario.name,
        "attack_type": scenario.attack_type,
        "intensity": scenario.intensity,
        "created_by": scenario.created_by,
        "created_at": scenario.created_at.isoformat() if scenario.created_at else None,
        "available": is_available(scenario.attack_type),
        "availability_note": availability_note(scenario.attack_type),
    }


def run_to_dict(
    run, dispatch: dict[str, Any] | None = None, available: bool | None = None
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "id": run.id,
        "scenario_id": run.scenario_id,
        "started_by": run.started_by,
        "started_at": run.started_at.isoformat() if run.started_at else None,
        "ended_at": run.ended_at.isoformat() if run.ended_at else None,
        "status": run.status.value if hasattr(run.status, "value") else str(run.status),
    }
    if dispatch is not None:
        out["dispatch"] = dispatch
    if available is not None:
        out["available"] = available
    return out


def seed_library(db) -> list:
    """Insert the seeded library when the scenarios table is empty.

    Returns the full list of scenarios afterwards. Idempotent: when rows
    already exist, nothing is inserted.
    """
    from app.models.scenario import Scenario

    existing = db.query(Scenario).all()
    if existing:
        return existing
    created = []
    for seed in SEED_SCENARIOS:
        row = Scenario(
            name=seed["name"],
            attack_type=seed["attack_type"],
            intensity=seed["intensity"],
            created_by=None,
        )
        db.add(row)
        created.append(row)
    db.commit()
    for row in created:
        db.refresh(row)
    return created


def dispatch_run(
    db,
    scenario,
    user_id: int | None,
    target: str,
    confirmation: str,
    intensity: int | None,
    duration_s: int | None,
) -> dict[str, Any]:
    """Create a ScenarioRun and dispatch it via the attack controller.

    Returns ``{"run": ..., "dispatch": ..., "available": bool,
    "error": str | None, "status_code": int | None}``. ``error`` is set
    (and the run marked ``failed``) when the safety gate refuses the run
    or the generator fails; ``dispatch`` is the controller's run record
    when one was produced. Blocked attack types produce a dispatch with
    status ``"unavailable"`` and the run is marked ``failed`` — the run
    did not (and must not) generate traffic.
    """
    from app.models.scenario import RunStatus, ScenarioRun

    run_intensity = intensity if intensity is not None else scenario.intensity
    run = ScenarioRun(
        scenario_id=scenario.id,
        started_by=user_id,
        started_at=datetime.now(UTC),
        status=RunStatus.RUNNING,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    def _finish(status: RunStatus, dispatch=None, error=None, code=None):
        run.status = status
        run.ended_at = datetime.now(UTC)
        db.commit()
        db.refresh(run)
        return {
            "run": run_to_dict(
                run, dispatch=dispatch, available=is_available(scenario.attack_type)
            ),
            "dispatch": dispatch,
            "available": is_available(scenario.attack_type),
            "error": error,
            "status_code": code,
        }

    if confirmation != OPERATOR_CONFIRMATION:
        return _finish(
            RunStatus.FAILED,
            error=(
                "operator confirmation required: pass confirmation "
                f"'{OPERATOR_CONFIRMATION}'"
            ),
            code=403,
        )

    attack = ATTACK_TYPE_TO_CONTROLLER.get(scenario.attack_type)
    if attack is None:
        return _finish(
            RunStatus.FAILED,
            error=(f"unknown attack_type {scenario.attack_type!r}"),
            code=422,
        )

    # These generators now have bounded implementations, but an API run must
    # execute inside the isolated attacker container. The backend currently
    # runs on the host (and on Vercel, where Docker is absent), so keep this
    # dispatch closed until the container execution bridge is available.
    if scenario.attack_type in BLOCKED_ATTACK_TYPES:
        from neuroshield_attacks._util import (
            finish_record,
            new_run_record,
            start_record,
            validate_run_params,
        )
        from neuroshield_attacks.safety import assert_sandbox_target

        try:
            assert_sandbox_target(target)
            duration = validate_run_params(run_intensity, duration_s)
        except ValueError as exc:
            return _finish(RunStatus.FAILED, error=str(exc), code=422)
        record = new_run_record(attack, target, run_intensity, duration)
        start_record(record)
        record = finish_record(
            record,
            "unavailable",
            "no traffic was generated: isolated container execution is not connected to the API",
        )
        return _finish(
            RunStatus.FAILED, dispatch=record, error=record["error"], code=200
        )

    try:
        from neuroshield_attacks import controller as attack_controller
        from neuroshield_attacks.safety import UnsafeTargetError
    except ImportError as exc:
        return _finish(
            RunStatus.FAILED, error=(f"attack controller unavailable: {exc}"), code=503
        )

    try:
        record = attack_controller.run_attack(
            attack,
            target=target,
            confirmation=confirmation,
            intensity=run_intensity,
            duration_s=duration_s,
        )
    except UnsafeTargetError as exc:
        return _finish(RunStatus.FAILED, error=str(exc), code=422)
    except PermissionError as exc:
        return _finish(RunStatus.FAILED, error=str(exc), code=403)
    except ValueError as exc:
        return _finish(RunStatus.FAILED, error=str(exc), code=422)
    except Exception as exc:  # noqa: BLE001 - a generator crash must not lose the run
        return _finish(RunStatus.FAILED, error=f"generator failed: {exc}", code=502)

    if record.get("status") == "unavailable":
        return _finish(
            RunStatus.FAILED, dispatch=record, error=record.get("error"), code=200
        )
    if record.get("status") == "failed":
        return _finish(
            RunStatus.FAILED, dispatch=record, error=record.get("error"), code=200
        )
    return _finish(RunStatus.COMPLETED, dispatch=record)


# Backwards-compatible name for the Phase 5 stub.
def run_scenario(*args, **kwargs):  # type: ignore[no-untyped-def]
    return dispatch_run(*args, **kwargs)
