"""Port scan via Nmap SYN scan — sandbox targets only.

SAFETY: the target is validated against ``172.30.0.0/24`` by
``safety.assert_sandbox_target`` before Nmap is invoked. A target outside
the sandbox is refused and Nmap never runs.

Behaviour:
- Runs ``nmap -sS -Pn -p <ports> <target>`` as a subprocess.
- The port list grows with intensity (10 ports per intensity level, from a
  fixed list of 100 common training ports) so intensity 1 is a light probe
  and intensity 10 covers all 100 ports.
- If Nmap is not installed, returns a failed run record with a clear error
  instead of crashing or pretending the scan happened.
- Parses Nmap grepable output (``-oG -``) for open ports; the record lists
  them in ``details["open_ports"]``. No results are invented: if Nmap
  reports nothing, the list is empty.
"""
from __future__ import annotations

import re
import subprocess

from ._util import (
    finish_record,
    log_event,
    new_run_record,
    start_record,
    validate_run_params,
)
from .safety import assert_sandbox_target

# 100 common ports used for training scans. Intensity N scans the first 10*N.
COMMON_PORTS = [
    20, 21, 22, 23, 25, 53, 69, 80, 110, 111,
    123, 135, 139, 143, 161, 389, 443, 445, 636, 873,
    993, 995, 1080, 1433, 1521, 1723, 2049, 2121, 2181, 2222,
    2375, 2376, 3000, 3128, 3306, 3389, 3690, 4000, 4040, 4369,
    5000, 5001, 5432, 5433, 5601, 5672, 5900, 5984, 6000, 6379,
    7000, 7001, 8000, 8001, 8008, 8009, 8010, 8080, 8081, 8082,
    8088, 8090, 8443, 8444, 8500, 8888, 8880, 9000, 9001, 9042,
    9080, 9090, 9092, 9100, 9200, 9300, 10000, 10001, 10002, 10003,
    11211, 12000, 15672, 16010, 18080, 20000, 27017, 28017, 50000, 50010,
    50070, 50075, 50090, 50100, 50200, 50300, 50400, 50500, 50600, 50700,
]

_OPEN_PORT_RE = re.compile(r"(\d+)/(open)/\w+")


def _ports_for_intensity(intensity: int) -> str:
    return ",".join(str(p) for p in COMMON_PORTS[: intensity * 10])


def run(target: str, intensity: int = 1, duration_s: int | None = None,
        timeout_s: int | None = None) -> dict:
    """SYN-scan *target* with Nmap and return a run record.

    ``duration_s`` is accepted for a uniform generator interface but Nmap
    scans are bounded by ``timeout_s`` (default 120 s) instead; the record
    keeps the validated duration for accounting.
    """
    assert_sandbox_target(target)  # SAFETY GATE — never remove or bypass.
    duration = validate_run_params(intensity, duration_s)
    record = new_run_record("port_scan", target, intensity, duration)
    start_record(record)

    ports = _ports_for_intensity(intensity)
    timeout = timeout_s if timeout_s is not None else 120
    cmd = ["nmap", "-sS", "-Pn", "-p", ports, "-oG", "-", target]
    log_event("nmap_start", run_id=record["run_id"], command=" ".join(cmd))
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except FileNotFoundError:
        return finish_record(
            record, status="failed",
            error="nmap is not installed on this host; install nmap or run "
                  "inside the sandbox attacker container",
        )
    except subprocess.TimeoutExpired:
        return finish_record(
            record, status="failed",
            error=f"nmap scan timed out after {timeout}s",
        )

    open_ports = sorted({int(m.group(1)) for m in _OPEN_PORT_RE.finditer(proc.stdout)})
    record["counts"] = {"ports_scanned": intensity * 10, "open_ports": len(open_ports)}
    record["details"] = {"open_ports": open_ports, "nmap_exit_code": proc.returncode}
    if proc.returncode != 0:
        return finish_record(
            record, status="failed",
            error=f"nmap exited with code {proc.returncode}: {proc.stderr.strip()[:300]}",
        )
    return finish_record(record)
