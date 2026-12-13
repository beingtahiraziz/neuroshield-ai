"""Shared helpers for the attack generators.

Every generator in this package MUST:

1. call :func:`neuroshield_attacks.safety.assert_sandbox_target` on its
   target before sending anything — targets outside ``172.30.0.0/24`` are
   refused, no exceptions, no bypass;
2. validate ``intensity`` (1-10) and ``duration_s`` (1-300 s) with
   :func:`validate_run_params`;
3. return a run record (dict) built by :func:`new_run_record` and log
   start/stop/counts as structured JSON lines via :func:`log_event`.

Nothing in this module sends traffic. Scapy is imported lazily by the
generators that need it so the package stays importable (and ``--help`` /
tests keep working) on machines without Scapy or root.
"""
from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone

MAX_INTENSITY = 10
MIN_INTENSITY = 1
MAX_DURATION_S = 300  # hard cap: no single generator run may exceed 5 minutes
DEFAULT_DURATION_S = 10

logger = logging.getLogger("neuroshield_attacks")


def utcnow_iso() -> str:
    """Current UTC time as an ISO-8601 string."""
    return datetime.now(timezone.utc).isoformat()


def log_event(event: str, **fields) -> None:
    """Emit one structured (JSON) log line for a run lifecycle event."""
    record = {"ts": utcnow_iso(), "event": event}
    record.update(fields)
    logger.info(json.dumps(record))


def validate_run_params(intensity: int, duration_s: int | None) -> int:
    """Validate intensity/duration; return the effective duration in seconds.

    Raises ValueError on out-of-range values. ``duration_s=None`` means
    "use the default" (:data:`DEFAULT_DURATION_S`).
    """
    if not isinstance(intensity, int) or isinstance(intensity, bool):
        raise ValueError(f"intensity must be an integer 1-{MAX_INTENSITY}, got {intensity!r}")
    if not MIN_INTENSITY <= intensity <= MAX_INTENSITY:
        raise ValueError(f"intensity must be {MIN_INTENSITY}-{MAX_INTENSITY}, got {intensity}")
    if duration_s is None:
        return DEFAULT_DURATION_S
    if not isinstance(duration_s, int) or isinstance(duration_s, bool):
        raise ValueError(f"duration_s must be an integer 1-{MAX_DURATION_S}, got {duration_s!r}")
    if not 1 <= duration_s <= MAX_DURATION_S:
        raise ValueError(f"duration_s must be 1-{MAX_DURATION_S}, got {duration_s}")
    return duration_s


def new_run_record(attack: str, target: str, intensity: int, duration_s: int) -> dict:
    """Create the run record every generator returns."""
    return {
        "run_id": uuid.uuid4().hex[:12],
        "attack": attack,
        "target": target,
        "intensity": intensity,
        "duration_s": duration_s,
        "status": "running",
        "started_at": utcnow_iso(),
        "ended_at": None,
        "counts": {},
        "details": {},
        "error": None,
    }


def finish_record(record: dict, status: str = "completed", error: str | None = None) -> dict:
    """Mark a run record finished and log its completion."""
    record["status"] = status
    record["ended_at"] = utcnow_iso()
    if error is not None:
        record["error"] = error
    log_event(
        "run_finished",
        run_id=record["run_id"],
        attack=record["attack"],
        target=record["target"],
        status=status,
        counts=record["counts"],
        error=error,
    )
    return record


def start_record(record: dict) -> None:
    """Log the start of a run (after the safety gate has passed)."""
    log_event(
        "run_started",
        run_id=record["run_id"],
        attack=record["attack"],
        target=record["target"],
        intensity=record["intensity"],
        duration_s=record["duration_s"],
    )


def require_scapy():
    """Import Scapy lazily; raise a clear error only when actually generating.

    Importing this package (or running its tests / --help) must never fail
    just because Scapy is not installed or the user is not root.
    """
    try:
        from scapy.all import IP, TCP, UDP, Raw, send  # noqa: F401
        import scapy.all as scapy_all
    except ImportError as exc:
        raise RuntimeError(
            "Scapy is required for this generator but is not installed. "
            "Install it (pip install scapy) and run inside the sandbox "
            "attacker container, or as root."
        ) from exc
    return scapy_all
