"""Bounded crafted packet traffic for the isolated training network."""

from ._util import (
    finish_record,
    new_run_record,
    require_scapy,
    start_record,
    validate_run_params,
)
from .safety import assert_sandbox_target


def run(
    target: str, intensity: int = 1, duration_s: int | None = None, port: int = 80
) -> dict:
    assert_sandbox_target(target)
    duration = validate_run_params(intensity, duration_s)
    if target != "172.30.0.10" or port != 80:
        raise ValueError("packet training target must be 172.30.0.10:80")
    record = new_run_record("packet_injection", target, intensity, duration)
    start_record(record)
    count = min(50, intensity * duration)
    try:
        scapy = require_scapy()
        packet = (
            scapy.IP(dst=target)
            / scapy.TCP(dport=port, flags="PA")
            / scapy.Raw(load=b"NEUROSHIELD-LAB-INJECTION")
        )
        scapy.send(packet, count=count, inter=0.05, verbose=False)
    except (OSError, RuntimeError) as exc:
        return finish_record(record, "failed", str(exc))
    record["counts"] = {"packets_sent": count}
    record["details"] = {"port": port, "payload": "fixed lab marker"}
    return finish_record(record)
