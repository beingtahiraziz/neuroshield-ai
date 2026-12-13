# Attack Generator — NeuroShield AI

Python package `neuroshield_attacks`. All traffic is generated **only**
inside the isolated sandbox. `safety.py` refuses to run unless the target
is inside `172.30.0.0/24` and the operator explicitly confirms it with
`I OWN THIS SANDBOX`.

## Status — Phase 5 Module B part A

Implemented (with tests):

- `safety.py` — sandbox-only enforcement (Phase 4)
- `config.py` — sandbox network `172.30.0.0/24`, target hosts
- `_util.py` — run records, validation (intensity 1-10, duration 1-300 s),
  structured JSON logging
- `controller.py` — validates the safety gate, then dispatches to the
  implemented generators; the three skeleton attacks below are reported
  as `unavailable` instead of faking a run
- `port_scan.py` — Nmap SYN scan (implemented in Module B; fails
  gracefully with a clear error when Nmap is not installed)
- `benign_traffic.py` — HTTP `GET /` + DNS-style UDP queries against
  sandbox targets only, at `intensity` requests/second for `duration_s`
- `replay.py` — `tcpreplay` wrapper for a local PCAP file, sandbox only;
  fails gracefully when tcpreplay or the file is missing

Still Phase 4 skeletons (NOT implemented in this phase — do not use):

- `syn_flood.py`, `brute_force.py`, `packet_injection.py` — dispatching
  one via the controller returns a run record with status `unavailable`
  and a clear error; no traffic is generated.

## Environment limitations (this VM)

- Docker is **not installed**: the sandbox itself cannot be started here,
  so the backend sandbox API returns HTTP 503 `Docker unavailable`.
- Nmap and tcpreplay are **not installed**: `port_scan` and `replay`
  return failed run records with a clear error instead of running.
  Generate traffic inside the sandbox `attacker` container, where the
  tools are installed, or install them on the host.

## Usage

```python
from neuroshield_attacks.controller import run_attack

run_attack("port_scan", "172.30.0.10", "I OWN THIS SANDBOX",
           intensity=2, duration_s=10)
run_attack("benign_traffic", "172.30.0.10", "I OWN THIS SANDBOX",
           intensity=3, duration_s=30)
run_attack("replay", "172.30.0.10", "I OWN THIS SANDBOX",
           pcap_path="captures/traffic.pcap")
```

## Tests

```bash
PYTHONPATH=. pytest tests -q   # 29 tests (safety, controller, benign, replay)
```
