# Deployment — NeuroShield AI

## Frontend (Vercel)

The Next.js frontend deploys to Vercel — see **`docs/vercel-deployment.md`**
for the exact steps (import `beingtahiraziz/neuroshield-ai`, team
`tahir-1da1`, Root Directory `frontend`, framework Next.js, env vars
`NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL`). Vercel hosts **only the
frontend**. The backend, database, sandbox and ML engine run elsewhere.

## Local (full stack)

```bash
cp .env.example .env   # edit placeholders (never commit .env)
./scripts/setup.sh
docker compose up --build        # db + backend + frontend
docker compose -f sandbox/docker-compose.sandbox.yml up -d   # sandbox only
```

Backend only (no Docker needed — SQLite dev fallback):

```bash
cd backend
DATABASE_URL=sqlite:///./neuroshield.db SECRET_KEY=<random> \
  ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=<strong> \
  uvicorn app.main:app --host 0.0.0.0 --port 8000
# curl http://localhost:8000/health
```

Frontend only (needs a backend URL in `frontend/.env.local`):

```bash
cd frontend
cp .env.example .env.local   # set NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL
npm ci && npm run dev        # http://localhost:3000
```

## Safety rules (non-negotiable)

- The sandbox network is `internal: true`. Never remove that flag.
- DVWA and the FTP/SSH targets are never exposed to the host or the internet.
- Attack code refuses to run outside the sandbox (see `attack-generator/`).
- SYN flood, brute force and packet injection are blocked: their
  generators were never implemented and report `unavailable`. Do not
  implement them by bypassing the safety flag.
- No production deployment is in scope for the FYP beyond the Vercel
  frontend. Local / lab only for the backend and sandbox.

## CORS

The backend allow-lists dashboard origins from `FRONTEND_URL`
(comma-separated). Local dev: `http://localhost:3000`. After deploying
the frontend to Vercel, add its URL there and restart the backend, or
browser calls are rejected and the dashboard shows “Backend offline”.

## What is NOT verified yet (Phase 6)

- Docker on this VM is absent, so `docker compose up` for the DB,
  backend and sandbox has **not** been run end-to-end here. Verify the
  Compose bring-up order, health checks and the sandbox smoke test on
  Tahir's machine (Docker installed), then record the results in
  `docs/testing.md`.
- TensorFlow retraining and CICIDS2017 retraining are outstanding (see
  `ml/README.md` / `docs/architecture.md`).
