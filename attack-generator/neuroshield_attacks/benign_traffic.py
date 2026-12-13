"""Benign background traffic — HTTP + DNS-style requests, sandbox only.

Generates normal-looking background traffic against a sandbox target
(typically the DVWA host at 172.30.0.10) so the detector learns what
"normal" looks like alongside attack traffic:

- HTTP: ``GET /`` on port 80 with a plain browser-style User-Agent.
- DNS-style: a minimal, well-formed DNS A-query packet (for
  ``dvwa.local``) sent by UDP to port 53. No external resolver is ever
  contacted; the target is validated by the safety gate first.

SAFETY: the target is validated against ``172.30.0.0/24`` by
``safety.assert_sandbox_target`` before any packet is sent. A target
outside the sandbox is refused and nothing is sent.

Behaviour:
- Intensity 1-10 sets the request rate (``intensity`` iterations per
  second; each iteration is one HTTP request + one DNS-style packet).
- The run lasts ``duration_s`` seconds (1-300, default 10).
- Counts are honest: a request that gets no response, a refused
  connection, or a timeout is counted as failed, never as success.
  No results are invented — if the target is down, successes stay 0.
"""
from __future__ import annotations

import http.client
import socket
import struct
import time

from ._util import (
    finish_record,
    log_event,
    new_run_record,
    start_record,
    validate_run_params,
)
from .safety import assert_sandbox_target

HTTP_PORT = 80
DNS_PORT = 53
_DNS_QUERY_NAME = b"dvwa.local"
_HTTP_PATH = "/"
_USER_AGENT = "NeuroShield-Benign/0.1 (training traffic)"


def _build_dns_query(transaction_id: int = 0x1234) -> bytes:
    """Minimal DNS query: one A-record question for ``dvwa.local``."""
    header = struct.pack(">HHHHHH", transaction_id, 0x0100, 1, 0, 0, 0)
    question = b"".join(
        bytes([len(part)]) + part for part in _DNS_QUERY_NAME.split(b".")
    ) + b"\x00" + struct.pack(">HH", 1, 1)  # A, IN
    return header + question


def _http_get(target: str, timeout_s: float = 2.0) -> int | None:
    """One HTTP GET; returns the status code, or None on any failure."""
    conn = http.client.HTTPConnection(target, HTTP_PORT, timeout=timeout_s)
    try:
        conn.request("GET", _HTTP_PATH, headers={"User-Agent": _USER_AGENT})
        return conn.getresponse().status
    except (OSError, http.client.HTTPException):
        return None
    finally:
        conn.close()


def _dns_query(target: str, timeout_s: float = 0.5) -> bool:
    """Send one DNS-style UDP query; True if the packet was sent."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(timeout_s)
    try:
        sock.sendto(_build_dns_query(), (target, DNS_PORT))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def run(target: str, intensity: int = 1, duration_s: int | None = None) -> dict:
    """Generate benign HTTP/DNS-style traffic for ``duration_s`` seconds.

    Returns a run record whose ``counts`` hold the real numbers of
    attempted / successful / failed HTTP requests and DNS-style packets.
    """
    assert_sandbox_target(target)  # SAFETY GATE — never remove or bypass.
    duration = validate_run_params(intensity, duration_s)
    record = new_run_record("benign_traffic", target, intensity, duration)
    start_record(record)

    interval = 1.0 / intensity
    deadline = time.monotonic() + duration
    http_attempts = http_success = http_failed = 0
    dns_sent = dns_failed = 0

    while time.monotonic() < deadline:
        iteration_start = time.monotonic()
        http_attempts += 1
        status = _http_get(target)
        if status is not None and status < 400:
            http_success += 1
        else:
            http_failed += 1
        if _dns_query(target):
            dns_sent += 1
        else:
            dns_failed += 1
        elapsed = time.monotonic() - iteration_start
        remaining = deadline - time.monotonic()
        if remaining > 0:
            time.sleep(min(max(interval - elapsed, 0.0), remaining))

    record["counts"] = {
        "http_attempts": http_attempts,
        "http_success": http_success,
        "http_failed": http_failed,
        "dns_sent": dns_sent,
        "dns_failed": dns_failed,
    }
    record["details"] = {"rate_per_second": intensity, "http_path": _HTTP_PATH}
    log_event(
        "benign_counts",
        run_id=record["run_id"],
        http_attempts=http_attempts,
        http_success=http_success,
        dns_sent=dns_sent,
    )
    return finish_record(record)
