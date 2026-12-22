"""Attack controller — Phase 5 Module B part A.

Dispatches one generator run behind the safety gate:

- target must be inside the sandbox network (``172.30.0.0/24``);
- operator must confirm with the exact string ``'I OWN THIS SANDBOX'``;
- intensity must be 1-10 and duration 1-300 s.

Implemented generators include Nmap, bounded SYN traffic, failed SSH
logins, crafted lab packets, benign traffic and PCAP replay.
Every dispatch is logged as structured JSON via ``_util.log_event``
and returns a run record built by ``_util.new_run_record``.
"""

from __future__ import annotations

from . import (
    benign_traffic,
    brute_force,
    packet_injection,
    port_scan,
    replay,
    syn_flood,
)
from ._util import (
    log_event,
    validate_run_params,
)
from .safety import assert_sandbox_target, confirm_operator

IMPLEMENTED_ATTACKS = (
    "port_scan",
    "benign_traffic",
    "replay",
    "syn_flood",
    "brute_force",
    "packet_injection",
)
SUPPORTED_ATTACKS = IMPLEMENTED_ATTACKS

_MODULES = {
    "port_scan": port_scan,
    "benign_traffic": benign_traffic,
    "replay": replay,
    "syn_flood": syn_flood,
    "brute_force": brute_force,
    "packet_injection": packet_injection,
}


def run_attack(
    attack: str,
    target: str,
    confirmation: str,
    intensity: int = 1,
    duration_s: int | None = None,
    **kwargs,
) -> dict:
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
