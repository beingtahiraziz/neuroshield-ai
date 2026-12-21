# Development Guide — NeuroShield AI

## Setup

```bash
./scripts/setup.sh   # creates backend venv, installs backend deps, checks Node/Docker
```

## Backend

```bash
cd backend && python -m pytest -q
uvicorn app.main:app --reload --port 8000
```

Style: Ruff + Black, type hints, mypy. No business logic in route handlers —
put it in `app/services/`; no SQL in services — put it in `app/repositories/`.

Full route table: `docs/api.md`. Test commands and counts:
`docs/testing.md` (backend 118, ML 33, attack-generator 29, frontend
Vitest 109 — verified 2026-12-21).

## Frontend

```bash
cd frontend && npm install && npm run dev   # http://localhost:3000
```

TypeScript strict, ESLint + Prettier. UI in `src/components/`, feature logic
in `src/features/`, API calls only via `src/services/`.

- **Design system:** dark-navy SOC tokens in `src/styles/tokens.css`
  (`#080A13` background, `#4268D5` accent, Space Grotesk / Inter /
  JetBrains Mono). Fonts are self-hosted woff2 — never fetch Google Fonts
  at build time.
- **Routes:** 15 user routes — `/`, `/about`, `/login`, `/dashboard` +
  12 dashboard pages (`alerts`, `analytics`, `dataset`, `flows`, `model`,
  `reports`, `sandbox`, `scenarios`, `settings`, `threats`, `users`).
- **Live feed:** tries WebSocket `/ws/live` while signed in, then falls
  back to REST polling every 2 s (`src/lib/livePoll.ts`,
  `POLL_INTERVAL_MS = 2000`). On Vercel serverless there is no WebSocket
  — polling only.
- **Environment:** `NEXT_PUBLIC_API_URL` is baked in at build time
  (rebuild after changing it); the browser must use
  `http://localhost:3000`, not `127.0.0.1:3000`, to match `FRONTEND_URL`
  (CORS).

## Serverless backend (`api/`)

`api/index.py` re-exports the FastAPI app for the Vercel Python runtime.
Its requirements (`api/requirements.txt`) are light-only — no
numpy/sklearn/pandas — so the import chain must stay ML-free and
inference falls back to the pure-stdlib light engine
(`ml/inference/light_engine.py`). SQLite in `/tmp` is per-invocation;
WebSockets do not work here. See `docs/vercel-deployment.md`.

## ML

```bash
./scripts/train-model.sh   # Phase 5: downloads/prepares CICIDS2017, trains, evaluates
```

Training data is never committed. See `ml/data/README.md`.

Run the ML tests from the repo root with `PYTHONPATH=.` — bare
`pytest ml/tests` fails to collect (`ModuleNotFoundError: No module
named 'ml'`):

```bash
PYTHONPATH=. backend/.venv/bin/pytest ml/tests -q   # 33 passed
```

The built model is the **scikit-learn MLP**, not TensorFlow (TensorFlow
could not be installed here; the Keras path exists but never ran). All
metrics are synthetic-only — see `GET /api/v1/score` and `docs/api.md`.
