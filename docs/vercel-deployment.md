# Vercel Deployment — NeuroShield AI frontend

Vercel hosts **only the Next.js frontend**. The FastAPI backend, the
PostgreSQL database, the Docker sandbox and the ML engine are **not**
hosted on Vercel — they run elsewhere (locally, or on a server you
control). The dashboard is built for exactly that split: when the API
is unreachable it shows an honest **“Backend offline”** banner and empty
sections, never invented data.

## What you need before you start

- The GitHub repo: **https://github.com/beingtahiraziz/neuroshield-ai**
  (branch `main`).
- A Vercel account on the team **tahir-1da1**:
  **https://vercel.com/tahir-1da1** (Tahir connects Vercel separately;
  no deployment is attempted from this repo).
- A reachable FastAPI backend URL (see “Backend” below). Without one,
  the deployed dashboard will show “Backend offline” — by design.

## Step 1 — Import the project

1. In Vercel, switch to the **tahir-1da1** team.
2. **Add New → Project → Import** the GitHub repository
   `beingtahiraziz/neuroshield-ai`.
3. When Vercel asks for the project settings, use exactly these:
   - **Framework Preset:** Next.js (auto-detected).
   - **Root Directory:** `frontend` — this is a monorepo; the Next.js
     app lives in `frontend/`, not at the repo root. The `vercel.json`
     in `frontend/` pins the build settings, but the Root Directory
     itself is a Vercel project setting, not something `vercel.json`
     can set — it must be set in the dashboard at import time.
   - **Build Command:** `npm run build` (from `frontend/vercel.json`).
   - **Install Command:** `npm ci` (from `frontend/vercel.json`).
   - **Output Directory:** leave as the Next.js default (`.next`).

## Step 2 — Environment variables

Set these in the Vercel project (**Settings → Environment Variables**),
for the **Production** (and Preview, if you want previews to work)
environment. There are no secrets here — these are public backend URLs
(they ship in the browser bundle by design: `NEXT_PUBLIC_*`).

| Variable | Value | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `https://<your-backend-host>` | REST base URL of the FastAPI backend, no trailing slash. Example: `https://api.neuroshield.example.com`. |
| `NEXT_PUBLIC_WS_URL` | `wss://<your-backend-host>` | WebSocket base for the `/ws/live` feed. Same host as the API, `wss://` scheme. If unset, it is derived from `NEXT_PUBLIC_API_URL` (`https://` → `wss://`). |

Do **not** set these to `localhost` on Vercel: `localhost` inside
Vercel's build/runtime means the Vercel server itself, not your
machine, and the dashboard would report “Backend offline” for every
visitor. The frontend code contains no hardcoded host at all — with
both variables unset it makes same-origin relative requests, which only
works if the backend is served from the same origin.

## Step 3 — Deploy

1. Click **Deploy**. Vercel installs with `npm ci`, builds with
   `npm run build`, and serves the static output.
2. Every push to `main` redeploys automatically (Vercel Git integration).
3. The deployment URL looks like
   `https://neuroshield-ai-<team>.vercel.app` (or your custom domain).

## Step 4 — Point the backend at the frontend (CORS)

The backend only accepts browser calls from origins listed in its
`FRONTEND_URL` env var (comma-separated). After Vercel gives you a
deployment URL, set it on the backend host:

```bash
FRONTEND_URL=https://neuroshield-ai-<team>.vercel.app
```

and restart the backend. Until then, browser calls from the Vercel
origin are rejected by CORS and the dashboard reports “Backend offline”.
Local development keeps `FRONTEND_URL=http://localhost:3000` (see
`.env.example`).

## What is NOT on Vercel

| Piece | Where it runs | Why not Vercel |
|---|---|---|
| FastAPI backend (`backend/`) | Your server / local machine | Needs long-lived processes, WebSockets, SQLite/PostgreSQL, and the ML model in-process. |
| PostgreSQL | Docker Compose / hosted Postgres | Stateful database; the backend connects via `DATABASE_URL`. |
| Docker sandbox (`sandbox/`) | A machine with Docker | Needs a Docker daemon and an isolated internal network. Vercel has neither. |
| ML engine (`ml/`) | Inside the backend process | Model artefacts + sklearn; scoring happens in-process in the backend. |
| Attack generator (`attack-generator/`) | Inside the sandbox network only | Must never run outside the isolated sandbox. |

## How the dashboard behaves without a backend

- **“Backend offline” banner** at the top of the dashboard, naming the
  configured API URL (or that `NEXT_PUBLIC_API_URL` is unset), as soon
  as the flows call fails with a network error.
- Per-section error banners (Flows / Alerts / Scenarios / Sandbox)
  naming the cause (unreachable vs. 401 vs. 501).
- Live-feed status shows “unavailable (backend down or /ws/live not
  implemented)” and the verdict feed stays empty.
- Metrics show `0` / `—` from zero loaded flows; no numbers are invented.
- Attack launches and alert triage fail with the backend's honest error
  (the buttons never claim an attack started when the API did not
  confirm it).

## Local preview of the Vercel setup

```bash
cd frontend
cp .env.example .env.local   # set NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL
npm ci
npm run build                # what Vercel runs
npm start                    # serves the production build locally
```

## Troubleshooting

- **Dashboard shows “Backend offline” on Vercel:** check
  `NEXT_PUBLIC_API_URL` in the Vercel project settings (wrong host,
  trailing slash, or `http://` instead of `https://`), then check the
  backend is actually running and reachable from the internet, then
  check `FRONTEND_URL` (CORS) on the backend.
- **Mixed-content errors in the browser console:** the page is `https://`
  but `NEXT_PUBLIC_API_URL` is `http://` — browsers block it. Use
  `https://` (and `wss://`) for the backend.
- **Build fails with a TypeScript/ESLint error:** run `npm run build`
  locally first — Vercel runs the same command.
- **“Root Directory” wrong:** if the import was created with the repo
  root instead of `frontend`, Vercel builds nothing (no `package.json`
  at the root). Fix it in **Settings → General → Root Directory** and
  redeploy.
