# NeuroShield AI — Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training

## Browser Cyber Lab (current primary experience)

Open `/lab` on the deployed site or run `cd frontend && npm install && npm run dev` and visit `http://localhost:3000/lab`. The Cyber Lab needs no account, backend, or API key. It loads the bundled 78-feature MLP weights and synthetic samples in a Web Worker, performs local inference, and keeps imported CSV/JSON files in the browser. It provides fourteen scenario choices (twelve attack variants across four trained classes, normal, and mixed), eight virtual service profiles, animated source-to-sensor-to-target paths, a grouped Attack theater with a distinct layout for each modeled class, measured flow factors, all model probabilities and a virtual outcome, local alerts, labeled import evaluation, IndexedDB session history, and CSV/JSON/PDF exports. `/docs` explains the required import format and limitations.

The scenario names and target choices are training narratives. Every replay uses stored synthetic feature vectors; changing a target does not send a packet or change the model features. The interface visualizes an attempted impact and a **virtual** defensive response. It does not execute an attack, control a real firewall, or establish real-world detection accuracy. The separate `/dashboard` and FastAPI stack remain available as optional legacy research infrastructure; some of their server-side features need a running backend. The historical notes below describe that stack.

> **Local verification (2026-12-22):** this extracted copy originally had no
> Git metadata and intentionally omits pickle/Keras model binaries. Git
> history was restored from the public remote. Its bundled
> pure-Python weights export serves the existing scikit-learn MLP locally.
> Verified in this environment: backend **116 passed / 3 skipped**, ML
> **30 / 3 skipped**, attack-generator **29 passed**, frontend Vitest
> **109 passed**, TypeScript, ESLint, production build and online npm audit
> (0 vulnerabilities). The frontend now uses Next.js 16.5.3, React 19 and
> Recharts 3. See `DEVELOPMENT_STATUS.md` for current evidence and caveats.
>
> **Deployment state (2026-12-22):** Tahir separately authorized pushes of
> `1d5086b` and `731cee6` to `main`. Vercel deployed both; live
> `/api/v1/health` and `/api/v1/score` returned JSON 200. Frontend CI and
> Security passed. Backend CI found a test that assumed the light engine
> after CI trained a sklearn pickle; a verified test correction is local.
> **Push rule (Tahir, 2026-12-21): do NOT push to GitHub or overwrite the
> main branch without Tahir's explicit authorization.**

## What this is

A safe, reproducible training platform for SOC analysts. A trainee launches a
real attack inside an isolated Docker network, the traffic is captured and
converted to CICIDS2017 flow features, a neural network classifies each flow,
and the verdict appears live on a Security Operations Center (SOC) dashboard.

- **Team:** Tahir Aziz (S23BINSE1M02023) and Muhammad Sohail (S23BINSE1M02029)
- **Supervisor:** Dr. Arif Mehmood
- **University:** Department of Information Security, Faculty of Computing,
  The Islamia University of Bahawalpur — BS Cyber Security, Session 2023–2027
- **Product name:** NeuroShield AI
- **Cost rule:** 100% free / open-source tools only. No paid services.
- **External API:** optional AbuseIPDB manual public IP checks; a free key is
  configured on the backend. See "API inventory" below.

## Design system — red and black SOC (current)

The application uses a charcoal and red SOC palette in
`frontend/src/styles/tokens.css`:

- Background `#08090D`, layered charcoal surfaces, restrained red accent
  `#E50924` and brighter interaction highlights
- Red identifies primary actions and current navigation; distinct status
  colors remain available for health and severity
- Space Grotesk headings, Inter body, JetBrains Mono for technical strings
  (IDs, IPs, log values); all fonts self-hosted as woff2
  (`next/font/local`) — the build never fetches Google Fonts
- Spacious section cards, clear borders, responsive grids and reduced motion
  support

## Routes

| Route | Page |
|---|---|
| `/` | Landing |
| `/about` | About |
| `/login` | Sign-in (email or `@username`) |
| `/dashboard` | SOC dashboard — 5 KPI cards, severity, trends, map, system status |
| `/dashboard/threats` | Threats |
| `/dashboard/flows` | Flows (search, filter, sort, paginate, CSV export) |
| `/dashboard/alerts` | Alerts + triage |
| `/dashboard/analytics` | Analytics |
| `/dashboard/model` | AI model — recorded metrics via `GET /api/v1/score` |
| `/dashboard/dataset` | Dataset |
| `/dashboard/scenarios` | Scenario library + runs |
| `/dashboard/sandbox` | Sandbox control (honest Docker-unavailable state) |
| `/dashboard/reports` | Reports / exports |
| `/dashboard/connections` | Platform API status and optional public IP checks |
| `/dashboard/settings` | Read-only configuration details |
| `/dashboard/users` | Users (admin: list, add, remove) |

The routes above are generated by the production build. The dashboard polls the API every
2 seconds (`POLL_INTERVAL_MS = 2000`); on the serverless deployment there
is no WebSocket streaming — see "Backend" below.

## Features (implemented — Phase 5 + serverless + redesign)

- Isolated Docker sandbox (`172.30.0.0/24`, internal only): DVWA + FTP/SSH targets
  (Docker not installed in the build VM — sandbox status returns an honest
  200 error state; start/stop/reset return 503 there, never a faked answer)
- Attack generator: port scan (Nmap), benign traffic, PCAP replay, plus bounded
  SYN, failed SSH login and fixed marker packet generators. The latter three
  remain unavailable in the web API until isolated container execution is
  connected and verified; the API generates no traffic for those scenarios.
- CICFlowMeter feature extraction, exact 78-feature CICIDS2017 schema (`ml/features/schema_78.json`)
- DNN: 78 → 256 → 128 → 64 → 5 classes, with a Random Forest baseline.
  The built model is the **scikit-learn MLP** (TensorFlow could not be
  installed in the build VM; the Keras path exists in code but was never
  run). A pure-stdlib **light engine** (`ml/inference/light_engine.py`,
  weights in `ml/models/neuroshield_dnn_weights.json`) reproduces the
  sklearn MLP exactly (max probability diff 2.22e-16, 0/28 mismatches)
  and is what runs on Vercel, where numpy/sklearn exceed the 250 MB
  function limit. Per-flow explanations (top contributing features) are
  included in every score response.
- FastAPI backend: REST API v1 + WebSocket live feed (`/ws/live`, local
  backend only) + 2-second REST polling fallback, JWT auth, RBAC
  (admin/instructor/trainee), audit log, rate limiting, CORS. Full route
  table: `docs/api.md`. New: `GET /api/v1/score` returns the recorded
  model metrics from `ml/models/dnn_metrics.json` (public, like `/health`;
  503 with an honest message when the file is absent).
- Next.js + React SOC dashboard in the red and black design system above,
  with honest loading, empty, error and "Backend offline" states — never
  demo data
- PostgreSQL persistence for flows, alerts, scenarios, users, and audit events
  (Alembic migration `0001`; SQLite dev fallback; SQLite in `/tmp` on
  Vercel serverless, per-invocation — flow history resets between cold starts)

## Backend — Vercel serverless (current plan)

The backend lives on the same hosting as the site: `api/index.py` re-exports
the FastAPI app as a Vercel Python serverless function, and the root
`vercel.json` rewrites `/api/:path*` → `/api/index`, so the dashboard calls
the same origin (`/api/v1/...`) by default. `api/requirements.txt` is
light-only — no numpy/sklearn/pandas (250 MB function limit) — so inference
uses the pure-stdlib light engine there. Honest serverless limits: SQLite in
`/tmp` is per-invocation, WebSockets do not work (the dashboard polls every
2 s instead), and there is no Docker daemon. See `docs/vercel-deployment.md`.
The earlier Render backend plan is superseded; `docs/RENDER_DEPLOY.md` is
kept as a fallback only, and its URL
(`https://neuroshield-backend-1-ks0l.onrender.com`) is dead (404 on every path).

## API inventory

- **Optional third-party API:** AbuseIPDB receives only a public IP entered
  by an instructor or admin for a manual reputation check.
- **The app's own API:** same-origin `/api` (Vercel serverless FastAPI) or
  `NEXT_PUBLIC_API_URL` — the project's own backend, no key.
- **World map:** no geolocation API — recorded flows carry no public IPs,
  so the map shows the sandbox network topology instead of invented
  attack origins.
- **Optional key:** `ABUSEIPDB_API_KEY` is configured in the backend
  environment only. The frontend never receives the key.

## Honest note on results

The FYP report claims 99.23% accuracy and a 0.992 macro F1-score on a balanced
3,000-flow test set. **That is a claim to reproduce, not a measured result:**
it was never measured on real CICIDS2017 data (the arithmetic itself is
correct — 2,977/3,000 = 99.23%). The current models score 1.0 on the
held-out split of **labelled synthetic flows** (200 flows, 40 per class —
see `ml/models/dnn_metrics.json` and `GET /api/v1/score`) — that must never
be quoted as real detection performance. Retraining on CICIDS2017 is
outstanding (Phase 6). Full audit: `~/memory/topics/neuroshield-ai.md`
(report audit, 2026-12-21).

## Honest limits (must stay true)

- Model is **scikit-learn MLP**, not TensorFlow/Keras.
- All model metrics are **synthetic-only**; 99.23% was never reproduced
  on real data.
- Only the **port-scan** generator is implemented and verified; SYN flood,
  brute force, packet injection are documented skeletons behind a safety flag.
- Docker sandbox **never run live** (no Docker in the build VM).
- Dashboard uses **2-second polling**, never WebSocket streaming, on the
  serverless deployment.
- On free Vercel, login/scoring/users work but flow history resets between
  cold starts.

## ML artefacts — RF pickle retrain (2026-12-21)

The saved `ml/models/neuroshield_rf.pkl` (written under scikit-learn 1.7.2)
could not be unpickled under the project's scikit-learn 1.10.0
(`TypeError` from `sklearn/tree/_tree.pyx`), so `ml.evaluate --model rf`
failed. The Random Forest was **retrained under sklearn 1.10.0 (seed 42)**;
its metrics are **byte-identical (1.0)** to the old ones, and the registry
(`ml/models/registry.json`) plus the light-weights JSON SHAs were refreshed.
Regression tests in `ml/tests/test_saved_artifacts.py` catch any recurrence.
The DNN pickle has the same version skew (it loads today, with a warning);
re-saving artefacts with the current sklearn would silence it.

## Technology stack

| Layer | Technology |
|---|---|
| Sandbox | Docker, Docker Compose, DVWA, FTP/SSH, tcpdump |
| Attacks | Python 3.11+, Nmap, Scapy, hping3, tcpreplay |
| ML | Scikit-Learn MLP (built model; TensorFlow/Keras path exists but never ran), CICFlowMeter, Google Colab (optional, training only) |
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL 16 (SQLite fallback; `/tmp` SQLite on Vercel serverless) |
| Frontend | Next.js 16.5.3, React 19, TypeScript, Recharts 3 (Vercel-hosted) |
| Quality | Ruff, Black, mypy, pytest, ESLint, Prettier, GitHub Actions, Gitleaks |

## Architecture

```
Attacker ──► Isolated sandbox (DVWA + FTP/SSH, internal only)
                │ tcpdump → PCAP
                ▼
CICFlowMeter / streaming extractor ──► 78 features ──► DNN inference
                │                      (sklearn MLP / light engine)
                └──────────► FastAPI (REST + 2s polling; WS local only)
                                  │  (Vercel serverless, same-origin /api)
                                  ▼
                              Next.js SOC dashboard (Vercel)
```

Full detail: `docs/architecture.md`. API: `docs/api.md`. Database: `docs/database.md`.
Vercel: `docs/vercel-deployment.md`.

## Repository structure

```
neuroshield-ai/
  sandbox/            isolated Docker network, targets, capture
  attack-generator/   neuroshield_attacks package (safety-gated)
  ml/                 schema, preprocessing, training, inference, tests
  backend/            FastAPI app (app/), Alembic, tests
  api/                Vercel serverless entry (re-exports FastAPI app)
  frontend/           Next.js app, src/ features + components
  database/           migrations, seeds, ERD
  docs/               architecture, API, DB, deployment, testing, Vercel
                      + verification/ (independent QA report + screenshots)
  infrastructure/     Dockerfiles, deployment examples
  scripts/            setup / run / reset / train / export helpers
  .github/workflows/  CI + secret scanning
  vercel.json         rewrites /api/:path* → /api/index
  package.json        root package (next 16.5.3) so Vercel detects Next.js
```

## Prerequisites

- Docker + Docker Compose v2, Python 3.11+, Node.js 20+, Git
- Linux (Ubuntu 22.04 recommended) with virtualisation (VT-x / AMD-V) for Docker
- 8-core CPU, 16 GB RAM, 256 GB SSD (per proposal); GPU optional, not required

## Installation

```bash
git clone https://github.com/beingtahiraziz/neuroshield-ai.git
cd neuroshield-ai
cp .env.example .env        # then edit placeholders; never commit .env
./scripts/setup.sh
```

## Environment setup

Copy `.env.example` to `.env`. All values are placeholders. Generate a real
`SECRET_KEY` locally, e.g. `python -c "import secrets; print(secrets.token_hex(32))"`.
Never put a real key, password, or token in the repo, in chat, or in `.env.example`.

Frontend URLs come only from the environment (`NEXT_PUBLIC_API_URL` /
`NEXT_PUBLIC_WS_URL` — see `frontend/.env.example`); no host is hardcoded
in the frontend. With both unset the frontend makes same-origin relative
requests (`/api/v1/...`), which is how the Vercel serverless backend is
reached. The backend allow-lists dashboard origins via `FRONTEND_URL`
(CORS).

## Run

```bash
make run        # backend only: FastAPI on http://localhost:8000
# then: curl http://localhost:8000/health
#        curl http://localhost:8000/api/v1/health
#        curl http://localhost:8000/api/v1/score
```

Full stack (`docker compose up`) is wired in `docker-compose.yml` — see
`docs/deployment.md`. The frontend deploys to Vercel — see
`docs/vercel-deployment.md` (repo root as project root, team `tahir-1da1`).

## Database setup

PostgreSQL 16 via Compose (`db` service). Migrations live in
`backend/alembic/`; the first migration (`0001_create_all_tables.py`)
creates all 7 tables. Do not hand-edit the schema. On Vercel serverless
the backend uses SQLite in `/tmp` (per-invocation); the lifespan hook
creates the tables and seeds the admin on every cold start.

## Testing

```bash
make test-backend   # backend pytest — see DEVELOPMENT_STATUS.md for the latest run
# Local run (2026-12-22, extracted ZIP): backend 116 passed / 3 skipped;
# ML 30 / 3 skipped; attack-generator 29; frontend Vitest 109.
# TypeScript, ESLint, build and npm audit passed; see DEVELOPMENT_STATUS.md.
```

## Deployment

Frontend + serverless backend: Vercel — `docs/vercel-deployment.md`.
Backend/sandbox: local / lab only — `docs/deployment.md`. No exposure of
DVWA outside the internal sandbox network — ever. **The live site is stale
(see the status box at the top); nothing deploys until Tahir authorizes
the GitHub push.**

## GitHub

https://github.com/beingtahiraziz/neuroshield-ai (branch `main`).
**No GitHub push without Tahir's explicit authorization** (2026-12-21).
Local history diverges from remote main (rewritten 2026-12-14, no remote
configured locally) — any future authorized push needs history
reconciliation, not a blind force-push. Do not push until you have checked
`git status` for `.env`, model files, PCAPs, or datasets — all are
gitignored, but verify anyway.

## License

MIT — see `LICENSE`.

# Optional threat intelligence connection

The Connections page checks the platform API and supports an optional AbuseIPDB lookup for public IP addresses entered by an admin or instructor. Set `ABUSEIPDB_API_KEY` in the **backend** environment to enable it. The key is never exposed to the browser. Each lookup sends only the entered public IP to AbuseIPDB; private and sandbox addresses are rejected, and lookups are limited to 10 per minute per client. The UI shows the provider's report count and confidence score as context, not an automated verdict. The free individual plan has a provider quota. See [AbuseIPDB API documentation](https://docs.abuseipdb.com/api/v2) and [pricing](https://www.abuseipdb.com/pricing).
