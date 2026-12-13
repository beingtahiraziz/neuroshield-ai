# Testing — NeuroShield AI

## What exists in Phase 4

- Backend skeleton tests: `backend/tests/unit/test_health.py` (real `/health`
  assertion) and `backend/tests/integration/test_api_smoke.py`.
- Attack-generator safety tests: `attack-generator/tests/test_safety.py`.
- CI runs backend lint + tests and frontend lint + build on every push/PR.

## What is claimed: nothing yet

No test results, pass rates, or model metrics are claimed in this repo.
Phase 7 will run the full suite (unit, integration, API, auth/RBAC, security,
responsive, performance) and record the actual results — including failures.

## Test plan (Phase 7)

Unit (preprocessing, inference, services) · integration (API + DB, WS broadcast)
· end-to-end (attack → capture → feature → verdict → dashboard) · security
(sandbox isolation, auth, RBAC, rate limiting) · performance (inference
latency, flood backpressure).
