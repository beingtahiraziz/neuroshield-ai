"""tcpreplay PCAP replay — sandbox targets only.

Replays a local PCAP file on the sandbox network with ``tcpreplay`` so
captured traffic (e.g. from the sandbox ``capture`` container) can be
re-injected for detector training.

SAFETY: the target is validated against ``172.30.0.0/24`` by
``safety.assert_sandbox_target`` before anything runs. The PCAP must be
a local file — no URL, no download, no external host.

Behaviour:
- ``pcap_path`` must exist or the run fails with a clear error.
- If ``tcpreplay`` is not installed, the run fails with a clear error
  instead of crashing or pretending the replay happened.
- Intensity 1-10 maps to tcpreplay's ``-M`` speed multiplier.
- ``duration_s`` (1-300, default 10) is kept for accounting and bounds
  the subprocess timeout (duration + 120 s); the replay itself ends
  when the PCAP is exhausted.
- The packet count comes only from tcpreplay's own output
  (``Actual: N packets``); if it cannot be parsed the count is omitted,
  never invented.
"""
from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path

from ._util import finish_record, new_run_record, start_record, validate_run_params
from .safety import assert_sandbox_target

_PACKETS_RE = re.compile(r"Actual:\s+(\d+)\s+packets", re.IGNORECASE)


def run(pcap_path: str | Path, target: str, intensity: int = 1,
        duration_s: int | None = None, interface: str = "eth0",
        timeout_s: int | None = None) -> dict:
    """Replay ``pcap_path`` with tcpreplay and return a run record."""
    assert_sandbox_target(target)  # SAFETY GATE — never remove or bypass.
    duration = validate_run_params(intensity, duration_s)
    record = new_run_record("replay", target, intensity, duration)
    record["details"] = {"pcap_path": str(pcap_path), "interface": interface}
    start_record(record)

    pcap = Path(pcap_path)
    if not pcap.is_file():
        return finish_record(
            record, status="failed",
            error=f"pcap file not found: {pcap_path}",
        )
    if shutil.which("tcpreplay") is None:
        return finish_record(
            record, status="failed",
            error="tcpreplay is not installed on this host; install tcpreplay "
                  "or run inside the sandbox attacker container",
        )

    timeout = timeout_s if timeout_s is not None else duration + 120
    cmd = ["tcpreplay", "-i", interface, "-M", str(intensity), str(pcap)]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return finish_record(
            record, status="failed",
            error=f"tcpreplay timed out after {timeout}s",
        )

    output = (proc.stdout or "") + "\n" + (proc.stderr or "")
    match = _PACKETS_RE.search(output)
    if match:
        record["counts"] = {"packets_replayed": int(match.group(1))}
    record["details"]["tcpreplay_exit_code"] = proc.returncode
    if proc.returncode != 0:
        return finish_record(
            record, status="failed",
            error=f"tcpreplay exited with code {proc.returncode}: "
                  f"{(proc.stderr or '').strip()[:300]}",
        )
    return finish_record(record)
