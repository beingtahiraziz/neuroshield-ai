# Vercel Deployment — NeuroShield AI frontend + serverless backend

Vercel hosts the Next.js frontend **and** the FastAPI backend as a Python
serverless function (`api/index.py`, same origin — the dashboard calls
`/api/v1/...` with no separate backend host by default). When the API is
unreachable the dashboard shows an honest **"Backend offline"** banner
and empty sections, never invented data.

> **Deployment state (2026-12-21):** the live site
> (https://neuroshield-ai-tahir-1da1.vercel.app) still serves the old
> black/red build and its login API answers 404. The deploy fix
> (`1dc150d`: root `package.json` + `/api` rewrite) and the dark-navy
> redesign are **local-only** — the three deployments from remote main
> `f4045fd` all ERRORed (see "Why the last deploy failed" below).
> **Push rule (Tahir, 2026-12-21): do NOT push to GitHub without Tahir's
> explicit authorization**, so nothing below can take effect until he
> authorizes the push.

## How the pieces fit on Vercel

| Piece | Where it runs on Vercel | Notes |
|---|---|---|
| Next.js frontend (`frontend/`) | Static build, served from the repo root project | Root `package.json` (next 16.5.3) exists so Vercel detects Next.js at the repo root; its `build` script runs `cd frontend && npm run build`. |
| FastAPI backend (`backend/` via `api/index.py`) | Python serverless function | Root `vercel.json` rewrites `/api/:path*` → `/api/index`. Light-only requirements (`api/requirements.txt`): no numpy/sklearn/pandas (250 MB function limit) — inference uses the pure-stdlib light engine. SQLite in `/tmp`, per-invocation: flow history resets between cold starts. WebSockets do NOT work here — the dashboard polls every 2 s instead. No Docker daemon: sandbox control stays honestly unavailable. |
| PostgreSQL | Not on Vercel | The serverless backend uses SQLite in `/tmp`; the lifespan hook creates tables and seeds the admin on every cold start. |
| Docker sandbox (`sandbox/`) | Not on Vercel | Needs a Docker daemon and an isolated internal network. Vercel has neither. |
| Attack generator (`attack-generator/`) | Not on Vercel | Must never run outside the isolated sandbox. |

## What you need before you start

- The GitHub repo: **https://github.com/beingtahiraziz/neuroshield-ai**
  (branch `main`).
- A Vercel account on the team **tahir-1da1**:
  **https://vercel.com/tahir-1da1** (Tahir connects Vercel separately;
  no deployment is attempted from this repo).
- Nothing else: with the serverless backend there is no separate backend
  host to provision. (The earlier Render backend plan is superseded;
  `docs/RENDER_DEPLOY.md` is kept as a fallback only, and its URL is dead.)

## Step 1 — Import the project

1. In Vercel, switch to the **tahir-1da1** team.
2. **Add New → Project → Import** the GitHub repository
   `beingtahiraziz/neuroshield-ai`.
3. When Vercel asks for the project settings, use exactly these:
   - **Framework Preset:** Next.js (auto-detected from the root
     `package.json`).
   - **Root Directory:** the repo root (the default — do **not** set it
     to `frontend`). The old `frontend` root directory is what broke the
     last deploy: with the project root at the repo root and no root
     `package.json`, Vercel never ran the frontend build (see below).
   - **Build Command:** `npm run build` (root `package.json` runs
     `cd frontend && npm run build`).
   - **Install Command:** installs **both** the root and the frontend
     dependencies (already set this way on the existing project — a
     fresh import must set it too, e.g. `npm ci && npm --prefix frontend ci`).
   - **Output Directory:** leave as the Next.js default (`.next`).
4. The root `vercel.json` (already in the repo) rewrites `/api/:path*`
   to `/api/index` — without it, `/api/v1/*` requests would never reach
   the Python function (only `/api` and `/api/index` map to it by
   default).

## Step 2 — Environment variables

Set these in the Vercel project (**Settings → Environment Variables**),
for the **Production** (and Preview, if you want previews to work)
environment. There are no secrets here — these are public backend URLs
(they ship in the browser bundle by design: `NEXT_PUBLIC_*`).

| Variable | Value | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | _(unset — same-origin default)_ | Leave unset on Vercel: the frontend makes same-origin relative requests (`/api/v1/...`) to the serverless backend. Set it only if the backend lives on a separate host. |
| `NEXT_PUBLIC_WS_URL` | _(unset on Vercel)_ | WebSocket base for the `/ws/live` feed. WebSockets do **not** work on Vercel serverless, so leave it unset there — the dashboard polls every 2 s instead. Only relevant for a local/remote backend that serves WebSockets. |
| `ADMIN_EMAIL` / `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Set by Tahir | Seed the dashboard admin (sign-in accepts email **or** `@username`). Pick them yourself; nothing is hardcoded in the repo. The seed is an upsert, so changing them in the hosting settings + redeploy updates the stored admin. |
| `SECRET_KEY` | Generate locally | Required JWT signing key, e.g. `python -c "import secrets; print(secrets.token_hex(32))"`. The Vercel function refuses to start if this is unset or still `change-me-in-env`. Never commit a real value. |
| `FRONTEND_URL` | The Vercel deployment URL | The backend allow-lists dashboard origins from this (comma-separated). On Vercel same-origin calls still pass through CORS as the deployed origin, so set it to the deployment URL. |

Do **not** set `NEXT_PUBLIC_API_URL` to `localhost` on Vercel:
`localhost` inside Vercel's build/runtime means the Vercel server
itself, not your machine, and the dashboard would report
"Backend offline" for every visitor.

## Step 3 — Deploy

1. Click **Deploy**. Vercel installs root + frontend dependencies,
   builds with `npm run build`, and serves the static output plus the
   `/api` serverless function.
2. Every push to `main` redeploys automatically (Vercel Git integration)
   — once a push is authorized.
3. The deployment URL looks like
   `https://neuroshield-ai-<team>.vercel.app` (or your custom domain).

## Step 4 — Verify the serverless backend

```bash
curl https://<deployment>/health            # full status document
curl https://<deployment>/api/v1/health     # versioned health
curl https://<deployment>/api/v1/score      # recorded model metrics
```

All three must answer 200. If `/api/v1/*` returns the frontend's HTML
instead of JSON, the `/api` rewrite is not in effect (see below).

## Why the last deploy failed (2026-12-14, fixed locally as `1dc150d`)

The three deployments from remote main `f4045fd` are all ERROR:

1. **`NEXT_NO_VERSION`** — with the project root at the repo root,
   Vercel found no `package.json` at the root and never ran the frontend
   build. Fix (in the repo, unpushed): root `package.json` with
   next 16.5.3, matching `frontend/`.
2. **No `/api` rewrite** — without a `vercel.json` rewrite, `/api/v1/*`
   would never reach `api/index.py` (only `/api` and `/api/index` map to
   it by default). Fix (in the repo, unpushed): root `vercel.json`
   rewriting `/api/:path*` → `/api/index`.
3. The live site therefore still serves the ed14054-era black/red build
   and `/api/*` returns the frontend's HTML (no backend function live).

Neither fix can reach Vercel until Tahir authorizes the GitHub push.

## How the dashboard behaves without a backend

- **"Backend offline" banner** at the top of the dashboard, naming the
  configured API URL (or that `NEXT_PUBLIC_API_URL` is unset), as soon
  as the flows call fails with a network error.
- Per-section error banners (Flows / Alerts / Scenarios / Sandbox)
  naming the cause (unreachable vs. 401 vs. 501).
- Live-feed status shows "unavailable (backend down or /ws/live not
  implemented)" and the verdict feed stays empty; on the serverless
  deployment the feed is polling-only by design (see above).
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

Environment notes from QA (2026-12-21): `NEXT_PUBLIC_API_URL` is baked
in at build time — setting it only at `next start` runtime does nothing,
so rebuild after changing it. And the browser must use
`http://localhost:3000` (not `http://127.0.0.1:3000`) to match
`FRONTEND_URL`, or the backend's CORS allow-list rejects the preflight.

## Troubleshooting

- **Dashboard shows "Backend offline" on Vercel:** check
  `NEXT_PUBLIC_API_URL` in the Vercel project settings (wrong host,
  trailing slash, or `http://` instead of `https://`), then check the
  backend is actually running and reachable from the internet, then
  check `FRONTEND_URL` (CORS) on the backend.
- **`/api/v1/*` returns HTML instead of JSON:** the `/api` rewrite is
  missing — the root `vercel.json` must be on the deployed branch.
- **Deploy fails with `NEXT_NO_VERSION`:** no `package.json` at the
  project root — the root `package.json` must be on the deployed branch.
- **Mixed-content errors in the browser console:** the page is `https://`
  but `NEXT_PUBLIC_API_URL` is `http://` — browsers block it. Use
  `https://` (and `wss://`) for the backend.
- **Build fails with a TypeScript/ESLint error:** run `npm run build`
  locally first — Vercel runs the same command.
- **Build fails fetching Google Fonts:** the fonts are self-hosted
  (`next/font/local`, `frontend/src/fonts`) — the build must never fetch
  Google Fonts. If a font import reappears, that is the regression.
- **"Root Directory" wrong:** if the import was created with `frontend`
  as the root, Vercel builds nothing from the repo root (no root
  `package.json` is used and the `/api` rewrite is ignored). Fix it in
  **Settings → General → Root Directory** (set to the repo root) and
  redeploy.
