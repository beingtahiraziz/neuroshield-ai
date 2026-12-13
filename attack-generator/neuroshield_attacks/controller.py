"""Attack controller — Phase 5 Module B part A.

Dispatches one generator run behind the safety gate:

- target must be inside the sandbox network (``172.30.0.0/24``);
- operator must confirm with the exact string ``'I OWN THIS SANDBOX'``;
- intensity must be 1-10 and duration 1-300 s.

Implemented generators in this phase: ``port_scan`` (Nmap SYN scan),
``benign_traffic`` (HTTP/DNS-style background traffic) and ``replay``
(tcpreplay of a local PCAP). The remaining attack generators —
``syn_flood``, ``brute_force`` and ``packet_injection`` — are still
Phase 4 skeletons: dispatching one returns a run record with status
``"unavailable"`` and a clear error instead of raising or faking a run.
Every dispatch is logged as structured JSON via ``_util.log_event``
and returns a run record built by ``_util.new_run_record``.
"""
from __future__ import annotations

from . import benign_traffic, port_scan, replay
from ._util import (
    finish_record,
    log_event,
    new_run_record,
    start_record,
    validate_run_params,
)
from .safety import assert_sandbox_target, confirm_operator

IMPLEMENTED_ATTACKS = ("port_scan", "benign_traffic", "replay")
NOT_IMPLEMENTED_ATTACKS = ("syn_flood", "brute_force", "packet_injection")
SUPPORTED_ATTACKS = IMPLEMENTED_ATTACKS + NOT_IMPLEMENTED_ATTACKS

_MODULES = {
    "port_scan": port_scan,
    "benign_traffic": benign_traffic,
    "replay": replay,
}


def run_attack(attack: str, target: str, confirmation: str, intensity: int = 1,
               duration_s: int | None = None, **kwargs) -> dict:
    """Validate the safety gate, then dispatch to the generator.

    ``kwargs`` are passed through to the generator (e.g. ``replay``
    requires ``pcap_path``; ``port_scan`` accepts ``timeout_s``).
    Raises ValueError for an unknown attack or out-of-range
    intensity/duration, UnsafeTargetError for a target outside the
    sandbox, and PermissionError when the operator confirmation is wrong.
    """
    if attack not in SUPPORTED_ATTACKS:
        raise ValueError(f"unknown attack: {attack!r}")
    assert_sandbox_target(target)  # SAFETY GATE — never remove or bypass.
    if not confirm_operator(confirmation):
        raise PermissionError("operator confirmation required: 'I OWN THIS SANDBOX'")
    duration = validate_run_params(intensity, duration_s)

    if attack in NOT_IMPLEMENTED_ATTACKS:
        record = new_run_record(attack, target, intensity, duration)
        start_record(record)
        return finish_record(
            record,
            status="unavailable",
            error=f"{attack} is not implemented in Phase 5 Module B part A "
                  "(still a Phase 4 skeleton); no traffic was generated",
        )

    if attack == "replay" and "pcap_path" not in kwargs:
        raise ValueError("replay requires pcap_path: path to a local PCAP file")

    log_event(
        "attack_dispatch",
        attack=attack,
        target=target,
        intensity=intensity,
        duration_s=duration,
    )
    return _MODULES[attack].run(
        target=target, intensity=intensity, duration_s=duration, **kwargs
    )
