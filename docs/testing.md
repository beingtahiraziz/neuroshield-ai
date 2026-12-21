# Testing — NeuroShield AI

## Results — verified 2026-12-21, this VM (local HEAD `1dc150d` + uncommitted redesign/QA-fix work)

| Suite | Command | Result |
|---|---|---|
| Backend | `backend/.venv/bin/pytest backend/tests -q` | **118 passed** |
| ML | `PYTHONPATH=. backend/.venv/bin/pytest ml/tests -q` | **33 passed** |
| Attack generator | `PYTHONPATH=. backend/.venv/bin/pytest attack-generator/tests -q` | **29 passed** |
| Frontend | `cd frontend && npm test` | **109 passed** (12 files, Vitest) |
| Frontend build | `cd frontend && npm run build` | **clean — 18 routes generated** |
| Lint/typecheck | `ruff check app tests`, `black --check app tests`, `mypy app` (backend); `npm run lint`, `prettier --check src tests app` (frontend); `npx tsc --noEmit` (frontend) | **all clean** |
| Live smoke | real `uvicorn` on 127.0.0.1:8123 | `/health` honest document, admin login + `/me`, `POST /flows/score` → SYNFlood 0.7334 ATTACK persisted (`db_flow_id` 1) with explanation, CORS preflight allows the configured origin |

Total: **180 Python tests + 109 frontend tests, 0 failures.**

What the suites cover: auth/JWT/RBAC, models, detection scoring +
alert thresholds + DB persistence, WebSocket broadcast + backpressure,
sandbox API/service (Docker mocked — Docker itself is absent here),
scenario CRUD + runs (including the blocked-attack `unavailable` path),
rate limiting, health subsystems, `GET /api/v1/score` (recorded metrics
+ 503 when the metrics file is absent), flows/alerts search/filter/
pagination/CSV export, explainability, model registry hashes, the
end-to-end attack-to-alert loop (synthetic flow → score → verdict → WS
broadcast → Alert persisted), ML preprocessing/training/inference/
explainability, saved-artefact regression tests (RF pickle retrain,
light-vs-sklearn parity), attack-generator safety gate + controller +
replay + benign traffic, and the frontend API client (envelopes,
normalization, triage route, URL handling) + stats + CSV + WS backoff
+ external-services inventory (zero external API calls).

## Independent QA evidence

Independent QA (workstream (e), 2026-12-21) re-ran every suite above
and drove the real local backend + production frontend in a headless
browser: all 15 routes HTTP 200 at 1280px and 390px, login, time-range,
search/sort/paginate, flow detail, alert triage, PortScan honest
failure, sandbox honest-unavailable, backend-offline banner, and a
network audit of 233 unique request URLs (localhost only — zero
external requests). Report + 39 screenshots:
`docs/verification/QA_REPORT_2026-12-21.md` and
`docs/verification/screenshots/`. Three bugs were found (users-page
390px overflow; sandbox-status 503 console noise on every dashboard
page — fixed by returning HTTP 200 with an error state; signed-out
401 console noise) — see the QA report and `DEVELOPMENT_STATUS.md` §4.

## What is NOT tested here (outstanding)

- **Docker-dependent steps** (sandbox start/stop/reset for real,
  Nmap port scan for real, tcpreplay): Docker is not installed in this
  VM. `sandbox_service` tests mock Docker; the real paths return an
  honest 503 here (status returns HTTP 200 with an error state — see
  `docs/api.md`). Verify on Tahir's machine — see Phase 6 notes in
  `docs/deployment.md`.
- **TensorFlow/Keras backend:** TensorFlow could not be installed here,
  so the DNN runs on the sklearn MLP fallback and the Keras path is
  covered only by code inspection, not execution.
- **CICIDS2017 data:** all model metrics are measured on labelled
  synthetic flows only (200-flow held-out evaluation, 40 per class —
  the 1.0 scores must never be quoted as real detection performance).
- **Live Vercel cold start:** the serverless backend was simulated
  locally only; a real Vercel cold start is unverifiable without a
  deploy, which is blocked on Tahir's push authorization.

## How to run

```bash
# Backend (from the repo root; uses in-memory SQLite, no Docker/Postgres needed)
backend/.venv/bin/pytest backend/tests -q
# from backend/: ruff check app tests && black --check app tests && mypy app

# ML + attack generator (from the repo root — PYTHONPATH=. is REQUIRED:
# bare `pytest ml/tests` fails to collect with
# `ModuleNotFoundError: No module named 'ml'`)
PYTHONPATH=. backend/.venv/bin/pytest ml/tests attack-generator/tests -q

# Frontend (from frontend/)
npm test            # vitest — 109 passed
npm run lint        # ESLint
npx tsc --noEmit    # typecheck
npm run build       # Next.js production build — 18 routes
npx prettier --check src tests app

# CI (GitHub Actions, .github/workflows/ci.yml) runs the backend lint +
# tests and the frontend lint + build on every push/PR. CI run #75 green.
```

## Environment notes (local QA, 2026-12-21)

- `NEXT_PUBLIC_API_URL` is **baked in at build time**. Setting it only
  at `next start` runtime does nothing — the browser falls back to
  same-origin `/api` calls that 404 and login fails. Rebuild after
  changing it.
- The browser must use `http://localhost:3000` (not
  `http://127.0.0.1:3000`) to match `FRONTEND_URL`, or the backend's
  CORS allow-list rejects the preflight.
- Non-fatal warnings in the suites: `sklearn InconsistentVersionWarning`
  — the saved DNN pickle was written under scikit-learn 1.7.2 but the
  venv runs 1.10.0. Tests pass; re-saving artefacts with the current
  sklearn would silence it. (The RF pickle had the same skew and could
  not be unpickled at all — it was retrained under 1.10.0, seed 42,
  metrics byte-identical; see README.md.)
- `npm audit` is blocked by VM registry policy (403 `policy_denied`) —
  noted, not a code issue.

## Test plan (Phase 7)

Unit (preprocessing, inference, services) · integration (API + DB, WS
broadcast) · end-to-end (attack → capture → feature → verdict →
dashboard) · security (sandbox isolation, auth, RBAC, rate limiting) ·
performance (inference latency, flood backpressure). The end-to-end
attack-to-alert loop is already covered at the API level
(`backend/tests/integration/test_e2e_loop.py`); the Docker-dependent
capture half awaits a machine with Docker.
