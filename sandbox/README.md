# Sandbox — NeuroShield AI

Isolated Docker network `172.30.0.0/24`, `internal: true` — no route to the
internet or to any production network. Bring up with:

```bash
docker compose -f sandbox/docker-compose.sandbox.yml up -d
./scripts/reset-sandbox.sh   # tears down and recreates it
```

Containers: `dvwa` (vulnerable web app, port 80), `ftp-ssh` (FTP 21 / SSH 22),
`attacker` (Nmap, Scapy, hping3), `capture` (tcpdump → PCAP on a shared volume).
Targets contain no real data and are reset by recreating the containers.

## Control API (Phase 5 Module B part A)

The backend controls the sandbox through `backend/app/services/sandbox_service.py`
(subprocess calls to `docker compose -f sandbox/docker-compose.sandbox.yml`):

- `GET /api/v1/sandbox/status` — current state from `docker compose ps`
- `POST /api/v1/sandbox/start` — `docker compose up -d`
- `POST /api/v1/sandbox/stop` — `docker compose down`
- `POST /api/v1/sandbox/reset` — `down` then `up -d`

Auth: start/stop/reset are staff-only (admin, instructor); status is readable
by any authenticated role (JWT + RBAC via `app.core.rbac.require_role`).

**Limitation — Docker is not installed in this VM.** Until Docker is
installed, every endpoint returns HTTP 503 `Docker unavailable` and no
container state is faked. The service detects the missing binary and
fails loudly; unit tests cover this path with mocks.
