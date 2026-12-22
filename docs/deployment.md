# Deployment — NeuroShield AI

## Frontend + serverless backend (Vercel)

The Next.js frontend **and** the FastAPI backend deploy to Vercel — see
**`docs/vercel-deployment.md`** for the exact steps (import
`beingtahiraziz/neuroshield-ai`, team `tahir-1da1`, project root = the
repo root, framework Next.js). The backend runs as a Python serverless
function (`api/index.py`, light-only requirements, SQLite in `/tmp`),
reached same-origin at `/api/v1/...` via the root `vercel.json` rewrite.
The Docker sandbox and the attack generator do **not** run on Vercel.

> **Deployment state (2026-12-22):** Tahir separately authorized pushes of
> `1d5086b` and `731cee6` to `main`; Vercel deployed both. Live
> `/api/v1/health` and `/api/v1/score` returned JSON 200. Frontend CI and
> Security passed. A backend CI test correction is verified locally and
> needs a separate push authorization.

## Backend fallback (Render — not the current plan)

The Vercel serverless backend supersedes the Render plan.
`docs/RENDER_DEPLOY.md` is kept as a fallback only; its URL
(`https://neuroshield-backend-1-ks0l.onrender.com`) is dead (404 on every
path). Do not point the frontend at it.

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
# curl http://localhost:8000/api/v1/score
```

Frontend only (needs a backend URL in `frontend/.env.local`):

```bash
cd frontend
cp .env.example .env.local   # set NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL
npm ci && npm run dev        # http://localhost:3000
```

Local serverless simulation (what Vercel runs): import the app from
`api/index.py` with the light-only requirements — no numpy/sklearn — and
exercise login, scoring, users and triage; the import chain must stay
ML-free (the detection service falls back to the pure-stdlib light
engine). See `docs/vercel-deployment.md`.

## Safety rules (non-negotiable)

- The sandbox network is `internal: true`. Never remove that flag.
- DVWA and the FTP/SSH targets are never exposed to the host or the internet.
- Attack code refuses to run outside the sandbox (see `attack-generator/`).
- SYN flood, brute force and packet injection are blocked: their
  generators were never implemented and report `unavailable`. Do not
  implement them by bypassing the safety flag.
- No production deployment is in scope for the FYP beyond the Vercel
  frontend + serverless backend. Local / lab only for the backend and sandbox.

## CORS

The backend allow-lists dashboard origins from `FRONTEND_URL`
(comma-separated). Local dev: `http://localhost:3000` — and the browser
must use `localhost:3000`, not `127.0.0.1:3000`, or the preflight is
rejected. After deploying the frontend to Vercel, add its URL there and
restart the backend, or browser calls are rejected and the dashboard
shows "Backend offline".

## What is NOT verified yet (Phase 6)

- Docker on this VM is absent, so `docker compose up` for the DB,
  backend and sandbox has **not** been run end-to-end here. Verify the
  Compose bring-up order, health checks and the sandbox smoke test on
  Tahir's machine (Docker installed), then record the results in
  `docs/testing.md`.
- TensorFlow retraining and CICIDS2017 retraining are outstanding (see
  `ml/README.md` / `docs/architecture.md`). All model metrics today are
  synthetic-only.
- A live Vercel cold start of the serverless backend is unverifiable
  without a deploy, which is blocked on Tahir's push authorization.
