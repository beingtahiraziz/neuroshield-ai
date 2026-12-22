"""Bounded SYN traffic for the isolated training network."""

import subprocess

from ._util import finish_record, new_run_record, start_record, validate_run_params
from .safety import assert_sandbox_target


def run(
    target: str, intensity: int = 1, duration_s: int | None = None, port: int = 80
) -> dict:
    assert_sandbox_target(target)
    duration = validate_run_params(intensity, duration_s)
    if not isinstance(port, int) or isinstance(port, bool) or not 1 <= port <= 65535:
        raise ValueError("port must be 1-65535")
    record = new_run_record("syn_flood", target, intensity, duration)
    start_record(record)
    count = min(200, intensity * duration * 2)
    command = [
        "hping3",
        "-S",
        "-p",
        str(port),
        "-c",
        str(count),
        "-i",
        "u100000",
        target,
    ]
    try:
        result = subprocess.run(
            command, capture_output=True, text=True, timeout=duration + 25, check=False
        )
    except (FileNotFoundError, subprocess.TimeoutExpired) as exc:
        return finish_record(record, "failed", str(exc))
    record["counts"] = {"syn_attempts_requested": count}
    record["details"] = {"port": port, "exit_code": result.returncode}
    if result.returncode:
        return finish_record(record, "failed", result.stderr.strip()[:300])
    return finish_record(record)
