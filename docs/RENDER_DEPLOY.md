# Hosting the NeuroShield AI backend on Render (free)

> **Fallback only — superseded (2026-12-21).** The current plan is the
> Vercel serverless backend (`api/`, same-origin `/api` — see
> `docs/vercel-deployment.md`). This Render path is kept as a fallback
> only. Note: the Render URL below is **dead** (404 on every path,
> `x-render-routing: no-server`) — a fresh Render deploy would be needed
> before this path could be used, and the frontend must not point at the
> dead URL.

The backend is a FastAPI app. It is **not hosted anywhere yet** — the
live dashboard shows "Backend offline" until this is done. The free
Render path below needs no payment and no code changes.

## What you need

- A free Render account (render.com) — sign up with GitHub so it can
  see the `beingtahiraziz/neuroshield-ai` repo.
- The admin email and password you want for the dashboard. Pick them
  yourself; nothing is hardcoded in the repo.

## Steps (about 10 minutes + deploy time)

1. In Render: **New + → Blueprint** → connect the
   `beingtahiraziz/neuroshield-ai` repo. Render reads `render.yaml`
   at the repo root and proposes one web service,
   `neuroshield-backend` (free plan, Docker runtime).
2. Render asks for the values marked `sync: false` in
   `render.yaml`:
   - `ADMIN_EMAIL` — e.g. your own email.
   - `ADMIN_USERNAME` — e.g. `@Tahir123`. Sign-in accepts the email
     **or** this username.
   - `ADMIN_PASSWORD` — a strong password you choose. This is the
     dashboard password.
   `SECRET_KEY` is generated for you; `CORS_ORIGINS` is pre-filled
   with the Vercel frontend URL. To change the admin password later,
   edit `ADMIN_PASSWORD` in Render and redeploy — the backend updates
   the stored password from the env vars on startup.
3. Click **Apply**. Render builds the Docker image
   (`infrastructure/docker/backend.Dockerfile`) and starts the service.
   First build takes a few minutes. The service URL will look like
   `https://neuroshield-backend-xxxx.onrender.com`.
4. Check it answers: open
   `https://neuroshield-backend-xxxx.onrender.com/health` in a browser.
   You should see JSON with `"status": "ok"` (or `"degraded"` while the
   model/Docker report their state — the backend is still up).
5. Point the frontend at it: in Vercel (project `neuroshield-ai` →
   Settings → Environment Variables) set
   `NEXT_PUBLIC_API_URL=https://neuroshield-backend-xxxx.onrender.com`
   (your real URL from step 3), then redeploy the frontend (Vercel →
   Deployments → ⋯ → Redeploy on the latest deployment). The dashboard
   banner should change from "Backend offline" to live, and sign-in
   with the admin email/password from step 2 will work.

## Honest limits of the free tier

- **Sleep:** free web services spin down after ~15 minutes without
  traffic and take ~30–60 seconds to wake on the first request. The
  dashboard will briefly show offline until it wakes.
- **Ephemeral disk:** no database is provisioned, so the backend uses
  its SQLite fallback. Users, flows and alerts do **not** survive a
  redeploy or restart. That is fine for the demo; a free Postgres can
  be added later (it expires after 30 days on Render's free tier) by
  setting `DATABASE_URL`.
- **No Docker-in-Docker:** the sandbox start/stop endpoints will
  report Docker unavailable on Render — the sandbox itself can only
  run where Docker is installed (your own machine). Attack generation
  that needs Nmap/Scapy also runs from the sandbox, not from Render.
  The dashboard, auth, scoring, alerts and triage all work on Render.

## If the deploy fails

- Build errors: check the Render deploy logs — the usual cause is a
  pip install failure; the requirements are the same ones CI installs
  on Python 3.11, so they should build.
- "Port" errors: the Dockerfile honours Render's `$PORT`; if Render
  reports the service never opened a port, check the logs for a
  uvicorn startup error (e.g. a missing env var).
