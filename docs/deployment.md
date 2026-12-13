# Deployment — NeuroShield AI

## Local (Phase 4/5)

```bash
cp .env.example .env   # edit placeholders
./scripts/setup.sh
docker compose up --build        # db + backend + frontend
docker compose -f sandbox/docker-compose.sandbox.yml up -d   # sandbox only
```

## Safety rules (non-negotiable)

- The sandbox network is `internal: true`. Never remove that flag.
- DVWA and the FTP/SSH targets are never exposed to the host or the internet.
- Attack code refuses to run outside the sandbox (see `attack-generator/`).
- No production deployment is in scope for the FYP. Local / lab only.

## What is NOT deployed yet

The full Compose stack is wired but the services are skeletons in Phase 4.
A verified end-to-end runbook (bring-up order, health checks, smoke test)
is produced in Phase 6 after integration.
