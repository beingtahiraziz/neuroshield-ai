# NeuroShield AI — Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training

> **Status: Phase 5 integration complete.**
> Auth, flow scoring with explanations, alerts, the scenario library,
> sandbox control, the live WebSocket feed and the SOC dashboard are
> implemented against the real FastAPI backend and tested (148 Python
> tests + 41 frontend tests, 0 failures — see `docs/testing.md`).
> The frontend is Vercel-ready (see `docs/vercel-deployment.md`).
> Known limits are stated honestly below — Docker, TensorFlow and
> CICIDS2017 verification are outstanding for a machine that has them.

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

## Features (implemented — Phase 5)

- Isolated Docker sandbox (`172.30.0.0/24`, internal only): DVWA + FTP/SSH targets
  (Docker not installed in the build VM — sandbox endpoints return an honest 503 there)
- Attack generator: port scan (Nmap), benign traffic, PCAP replay — plus a
  seeded scenario library. **SYN flood, brute force and packet injection are
  blocked**: the generators were never implemented and report `unavailable`
  instead of generating traffic.
- CICFlowMeter feature extraction, exact 78-feature CICIDS2017 schema (`ml/features/schema_78.json`)
- DNN: 78 → 256 → 128 → 64 → 5 classes, with a Random Forest baseline.
  Currently the **sklearn MLP fallback** (TensorFlow could not be installed
  in the build VM); the Keras backend is used automatically when TensorFlow
  imports. Per-flow explanations (top contributing features) are included
  in every score response.
- FastAPI backend: REST API v1 + WebSocket live verdicts (`/ws/live`), JWT
  auth, RBAC (admin/instructor/trainee), audit log, rate limiting, CORS
- Next.js + React SOC dashboard in the red/black design system
  (`#080808` / `#141414` / `#E50914` / `#8B0000`), with honest loading,
  empty, error and “Backend offline” states — never demo data
- PostgreSQL persistence for flows, alerts, scenarios, users, and audit events
  (Alembic migration `0001`; SQLite dev fallback)

## Honest note on results

The FYP report claims 99.23% accuracy and a 0.992 macro F1-score on a balanced
3,000-flow test set. **That is a claim to reproduce, not a verified result.**
The current models score 1.0 on the held-out split of **labelled synthetic
flows** (1,000 rows, trivially separable) — that must never be quoted as real
detection performance. Retraining on CICIDS2017 is outstanding (Phase 6).

## Technology stack

| Layer | Technology |
|---|---|
| Sandbox | Docker, Docker Compose, DVWA, FTP/SSH, tcpdump |
| Attacks | Python 3.11+, Nmap, Scapy, hping3, tcpreplay |
| ML | TensorFlow/Keras (when available), Scikit-Learn, CICFlowMeter, Google Colab (optional, training only) |
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL 16 |
| Frontend | Next.js 14, React, TypeScript, Recharts (Vercel-hosted) |
| Quality | Ruff, Black, mypy, pytest, ESLint, Prettier, GitHub Actions, Gitleaks |

## Architecture

```
Attacker ──► Isolated sandbox (DVWA + FTP/SSH, internal only)
                │ tcpdump → PCAP
                ▼
CICFlowMeter / streaming extractor ──► 78 features ──► DNN inference
                │                                        │
                └──────────► FastAPI (REST + WebSocket) ──► PostgreSQL
                                        │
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
  ml/                 schema, preprocessing, training, inference
  backend/            FastAPI app (app/), Alembic, tests
  frontend/           Next.js 14 app, src/ features + components
  database/           migrations, seeds, ERD
  docs/               architecture, API, DB, deployment, testing, Vercel
  infrastructure/     Dockerfiles, deployment examples
  scripts/            setup / run / reset / train / export helpers
  .github/workflows/  CI + secret scanning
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
in the frontend. The backend allow-lists dashboard origins via `FRONTEND_URL`
(CORS).

## Run

```bash
make run        # backend only: FastAPI on http://localhost:8000
# then: curl http://localhost:8000/health
#        curl http://localhost:8000/api/v1/health
```

Full stack (`docker compose up`) is wired in `docker-compose.yml` — see
`docs/deployment.md`. The frontend deploys to Vercel — see
`docs/vercel-deployment.md` (Root Directory `frontend`, team `tahir-1da1`).

## Database setup

PostgreSQL 16 via Compose (`db` service). Migrations live in
`backend/alembic/`; the first migration (`0001_create_all_tables.py`)
creates all 7 tables. Do not hand-edit the schema.

## Testing

```bash
make test-backend   # backend pytest (90 tests)
make lint           # Ruff + Black check (backend), ESLint (frontend)
# Full numbers: backend 90, ML 29, attack-generator 29, frontend 41 — see docs/testing.md
```

## Deployment

Frontend: Vercel — `docs/vercel-deployment.md`. Backend/sandbox: local /
lab only — `docs/deployment.md`. No exposure of DVWA outside the internal
sandbox network — ever.

## GitHub

https://github.com/beingtahiraziz/neuroshield-ai (branch `main`).
Pushes go through the browser route (MCP/API push returns 403 in this
environment). Do not push until you have checked `git status` for `.env`,
model files, PCAPs, or datasets — all are gitignored, but verify anyway.

## License

MIT — see `LICENSE`.
