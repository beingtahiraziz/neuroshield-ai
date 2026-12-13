# Testing — NeuroShield AI

## Results — Phase 5 integration (measured 2026-12-14, this VM)

| Suite | Command | Result |
|---|---|---|
| Backend | `cd backend && python -m pytest -q` | **90 passed** |
| ML | `python -m pytest ml/tests -q` | **29 passed** |
| Attack generator | `python -m pytest attack-generator/tests -q` | **29 passed** |
| Frontend | `cd frontend && npm test` | **41 passed** |
| Frontend build | `cd frontend && npm run build` | **passes** (Next.js 14, 7 static pages) |
| Lint/typecheck | `ruff check app tests`, `black --check app tests`, `mypy app` (backend); `npm run lint`, `prettier --check src tests app` (frontend) | **all clean** |
| Live smoke | real `uvicorn` on 127.0.0.1:8123 | `/health` honest document, admin login + `/me`, `POST /flows/score` → SYNFlood 0.7334 ATTACK persisted (`db_flow_id` 1) with explanation, CORS preflight allows the configured origin |

Total: **148 Python tests + 41 frontend tests, 0 failures.**

What the suites cover: auth/JWT/RBAC, models, detection scoring +
alert thresholds + DB persistence, WebSocket broadcast + backpressure,
sandbox API/service (Docker mocked — Docker itself is absent here),
scenario CRUD + runs (including the blocked-attack `unavailable` path),
rate limiting, health subsystems, flows/alerts search/filter/pagination/
CSV export, explainability, model registry hashes, the end-to-end
attack-to-alert loop (synthetic flow → score → verdict → WS broadcast →
Alert persisted), ML preprocessing/training/inference/explainability,
attack-generator safety gate + controller + replay + benign traffic, and
the frontend API client (envelopes, normalization, triage route, URL
handling) + stats + CSV + WS backoff.

## What is NOT tested here (outstanding)

- **Docker-dependent steps** (sandbox start/stop/reset for real,
  Nmap port scan for real, tcpreplay): Docker is not installed in this
  VM. `sandbox_service` tests mock Docker; the real paths return an
  honest 503 here. Verify on Tahir's machine — see Phase 6 notes in
  `docs/deployment.md`.
- **TensorFlow/Keras backend:** TensorFlow could not be installed here,
  so the DNN runs on the sklearn MLP fallback and the Keras path is
  covered only by code inspection, not execution.
- **CICIDS2017 data:** all model metrics are measured on labelled
  synthetic flows only (1,000 rows, trivially separable — the 1.0
  held-out scores must never be quoted as real detection performance).
- **Real browser rendering:** the dashboard's offline banner and live
  feed are verified by code inspection + unit tests, not by driving a
  browser against a live backend.

## How to run

```bash
# Backend (from backend/; uses in-memory SQLite, no Docker/Postgres needed)
python -m pytest -q
ruff check app tests && black --check app tests && mypy app

# ML + attack generator (from the repo root)
python -m pytest ml/tests attack-generator/tests -q

# Frontend (from frontend/)
npm test            # vitest
npm run lint        # ESLint
npm run build       # Next.js production build
npx prettier --check src tests app

# CI (GitHub Actions, .github/workflows/ci.yml) runs the backend lint +
# tests and the frontend lint + build on every push/PR. The backend job
# previously failed on 31 ruff errors; they are fixed in Phase 5
# integration (26× B008 via module-level dependency singletons, 2× RUF015,
# S110, plus import/lint cleanup) — ruff, black and mypy are clean now.
```

## Test plan (Phase 7)

Unit (preprocessing, inference, services) · integration (API + DB, WS
broadcast) · end-to-end (attack → capture → feature → verdict →
dashboard) · security (sandbox isolation, auth, RBAC, rate limiting) ·
performance (inference latency, flood backpressure). The end-to-end
attack-to-alert loop is already covered at the API level
(`backend/tests/integration/test_e2e_loop.py`); the Docker-dependent
capture half awaits a machine with Docker.
