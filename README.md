# NeuroShield AI — Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training

> **Status: Phase 4 — Repository Setup (skeleton).**
> The repository structure, configuration, documentation, and minimal runnable
> scaffolding are in place. Full implementation of the sandbox, attack generator,
> ML detection engine, and SOC dashboard follows in **Phase 5**.
> Nothing in this repo pretends that detection, attack generation, or model
> evaluation is already complete.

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

## Features (planned — Phase 5)

- Isolated Docker sandbox (`172.30.0.0/24`, internal only): DVWA + FTP/SSH targets
- Attack generator: port scan, SYN flood, brute force, packet injection, benign traffic, PCAP replay
- CICFlowMeter feature extraction, exact 78-feature CICIDS2017 schema (`ml/features/schema_78.json`)
- TensorFlow/Keras DNN: 78 → 256 → 128 → 64 → 5 classes, with a Random Forest baseline
- FastAPI backend: REST API v1 + WebSocket live verdicts, JWT auth, RBAC, audit log
- Next.js + React SOC dashboard in the red/black design system (`frontend/src/styles/tokens.css`)
- PostgreSQL persistence for flows, alerts, scenarios, users, and audit events

## Honest note on results

The FYP report claims 99.23% accuracy and a 0.992 macro F1-score on a balanced
3,000-flow test set. **That is a claim to reproduce, not a verified result.**
Phase 5 will retrain and re-evaluate from scratch; Phase 7 will report only
the metrics actually measured, even if they differ.

## Technology stack

| Layer | Technology |
|---|---|
| Sandbox | Docker, Docker Compose, DVWA, FTP/SSH, tcpdump |
| Attacks | Python 3.11+, Nmap, Scapy, hping3, tcpreplay |
| ML | TensorFlow/Keras, Scikit-Learn, CICFlowMeter, Google Colab (optional, training only) |
| Backend | FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostgreSQL 16 |
| Frontend | Next.js 14, React, TypeScript, Recharts |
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
                              Next.js SOC dashboard
```

Full detail: `docs/architecture.md`. API: `docs/api.md`. Database: `docs/database.md`.

## Repository structure

```
neuroshield-ai/
  sandbox/            isolated Docker network, targets, capture
  attack-generator/   neuroshield_attacks package (safety-gated)
  ml/                 schema, preprocessing, training, inference
  backend/            FastAPI app (app/), Alembic, tests
  frontend/           Next.js 14 app, src/ features + components
  database/           migrations, seeds, ERD
  docs/               architecture, API, DB, deployment, testing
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
git clone <your-repo-url> neuroshield-ai   # GitHub not connected yet — see below
cd neuroshield-ai
cp .env.example .env        # then edit placeholders; never commit .env
./scripts/setup.sh
```

## Environment setup

Copy `.env.example` to `.env`. All values are placeholders. Generate a real
`SECRET_KEY` locally, e.g. `python -c "import secrets; print(secrets.token_hex(32))"`.
Never put a real key, password, or token in the repo, in chat, or in `.env.example`.

## Run (Phase 4 skeleton)

```bash
make run        # backend only: FastAPI on http://localhost:8000
# then: curl http://localhost:8000/health
#        curl http://localhost:8000/api/v1/health
```

Full stack (`docker compose up`) is wired in `docker-compose.yml` but the
frontend/backend/sandbox services are skeletons in Phase 4; the complete
runbook lands in Phase 5/6 — see `docs/deployment.md`.

## Database setup

PostgreSQL 16 via Compose (`db` service). Migrations live in
`backend/alembic/` and `database/migrations/`; the first real migration is
created in Phase 5 when the models are finalised. Do not hand-edit the schema.

## Testing

```bash
make test-backend   # pytest (skeleton tests in Phase 4)
make lint           # Ruff + Black check (backend), ESLint (frontend)
```

No test results are claimed yet. Phase 7 will run the full suite and record
actual results.

## Deployment

See `docs/deployment.md`. Local Docker Compose only in Phase 4/5.
No production deployment, no public hosting, and no exposure of DVWA
outside the internal sandbox network — ever.

## GitHub

GitHub is **not connected** in this environment. This repo was initialised
locally only. To publish, create a repo (private recommended until the FYP
is submitted), then:

```bash
git remote add origin https://github.com/<you>/neuroshield-ai.git
git push -u origin main
```

Do not push until you have checked `git status` for `.env`, model files,
PCAPs, or datasets — all are gitignored, but verify anyway.

## License

MIT — see `LICENSE`.
