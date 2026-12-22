# Testing — NeuroShield AI

## Current local results

Verified in the extracted source ZIP on 2026-12-22. The ZIP has no `.git`
metadata, and model pickle/Keras binaries are intentionally absent.

| Area | Command | Result |
|---|---|---|
| Backend | `python -m pytest tests -q` from `backend/` | **116 passed, 3 skipped** |
| ML | `PYTHONPATH=. python -m pytest ml/tests -q` from repo root | **30 passed, 3 skipped** |
| Attack generator | `python -m pytest tests -q` from `attack-generator/` | **29 passed** |
| Frontend | `npm test` from `frontend/` | **109 passed** (12 files, Vitest 5.1.2) |
| TypeScript | `npx tsc --noEmit` from `frontend/` | **passed** |
| ESLint | `npm run lint` from `frontend/` | **passed** |
| Production build | `npm run build` from `frontend/` | **passed** (15 application routes) |
| Backend lint | `ruff check app tests` from `backend/` | **passed** |
| Dependency audit | `npm audit --audit-level=high` from `frontend/` | **0 vulnerabilities** |

Skipped tests require omitted `.pkl` / `.joblib` model artifacts. The bundled
`neuroshield_dnn_weights.json` is exercised by the light-engine tests and by
the backend scoring path. Three pytest dependency deprecation warnings remain
in the backend; they do not fail the suite.

The current aggregate is **284 passed, 6 skipped** across Python and frontend
tests. No CICIDS2017 result is produced by these tests.

## Coverage

The suites cover auth/JWT/RBAC, API validation, health, model scoring,
alert thresholds and triage, database persistence, WebSocket broadcast,
sandbox-unavailable behavior, scenario outcomes, rate limiting, flow and alert
search/filter/pagination/CSV export, preprocessing, model registry metadata,
light-engine inference/explanations, attack-generator safety, frontend API
normalization, dashboard metrics, CSV output and polling behavior.

## Historical browser QA

The earlier 2026-12-21 QA run used a local backend and production frontend at
desktop and mobile widths. Its route, flow, alert, sandbox and offline checks
are recorded in
[`docs/verification/QA_REPORT_2026-12-21.md`](verification/QA_REPORT_2026-12-21.md)
with screenshots in `docs/verification/screenshots/`. That browser-level
review was not repeated in the current extracted ZIP, so it is not counted as
current verification.

## Not verified in this environment

- **Live responsive browser QA:** no browser-level route/viewport pass was run
  during this checkout review.
- **Docker-dependent operations:** Docker was unavailable. Real sandbox
  start/stop/reset, Nmap scans, and PCAP replay were not executed.
- **Pickle model parity:** the source ZIP omits the sklearn model pickle and
  scaler, so the three parity checks that require those artifacts are skipped.
  The checked-in light weights are the existing MLP export; no retraining or
  real-data evaluation was performed.
- **CICIDS2017:** no dataset is included. Existing metrics remain
  synthetic-only.
- **Live Vercel deployment:** no deployment or GitHub push was made.

## Run locally

From the repo root:

```bash
python -m pip install -r backend/requirements.txt
python -m pytest backend/tests -q
PYTHONPATH=. python -m pytest ml/tests -q
python -m pytest attack-generator/tests -q
```

From `frontend/`:

```bash
npm ci
npm test
npx tsc --noEmit
npm run lint
npm run build
npm audit --audit-level=high
```

For PowerShell, set the ML import path before its test command:
`$env:PYTHONPATH='.'`.

## Environment notes

- `NEXT_PUBLIC_API_URL` is baked into the frontend at build time; rebuild
  after changing it.
- The configured backend CORS origin must match the browser origin.
- `NEUROSHIELD_LIGHT_ENGINE=1` forces the pure-Python inference engine.
  Without a bundled sklearn pickle, the backend also uses the checked-in
  light-weight export of the same MLP. If no valid model weights exist,
  scoring returns an honest unavailable response.
- Python test runs currently warn about pytest/AnyIO compatibility, Starlette's
  `httpx` TestClient deprecation, and Pydantic's class-based settings config.
