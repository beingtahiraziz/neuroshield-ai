# Architecture — NeuroShield AI

## Pipeline (as implemented, Phase 5 integration)

Attacker → isolated sandbox → tcpdump (PCAP) → CICFlowMeter / streaming
extractor → 78 features → DNN inference → FastAPI (REST + WebSocket) →
PostgreSQL (or SQLite dev fallback) → Next.js SOC dashboard.

Live status of each hop (measured 2026-12-14, this VM):

- **Sandbox / Docker:** not installed here — every sandbox endpoint
  returns an honest 503. Outstanding for Tahir's machine.
- **Attack generator:** port scan (Nmap), benign traffic, PCAP replay
  implemented; SYN flood, brute force, packet injection are blocked
  skeletons that report `unavailable` and never generate traffic.
- **ML:** sklearn MLP fallback DNN + RandomForest baseline, trained on
  labelled synthetic flows (1,000 rows). TensorFlow could not be
  installed here (635 MB wheel failed) — the Keras backend is
  implemented and used automatically when TensorFlow imports.
- **Backend:** FastAPI, JWT + RBAC, audit log, rate limiting, CORS,
  detection service, WebSocket broadcast — implemented and tested.
- **Frontend:** Next.js 14 dashboard, Vercel-ready (see
  `docs/vercel-deployment.md`). Vercel hosts only the frontend.

## Modules and boundaries

| Module | Owns | Must not own |
|---|---|---|
| `sandbox/` | Isolated network, targets, capture | Detection, UI |
| `attack-generator/` | Traffic generation, safety gate | Detection, persistence |
| `ml/` | Schema, preprocessing, training, inference, registry | HTTP, UI, sandbox control |
| `backend/` | API, auth/RBAC, persistence, WebSocket broadcast, CORS, rate limiting | Model training, packet crafting |
| `frontend/` | Presentation, API/WS clients, wire-format normalization | Business logic, secrets, hardcoded hosts |
| `database/` | Schema, migrations, seeds | Application code |

## Key decisions

- Keep the proposal stack: FastAPI + Next.js, TensorFlow/Keras, Docker.
- PostgreSQL 16 in production; SQLite file fallback for local dev/tests
  only (`DATABASE_URL` unset). Tests always use in-memory SQLite.
- One canonical feature schema (`ml/features/schema_78.json`) shared by
  training and live inference, so the two can never drift apart.
- No demo/simulated verdict mode in the product. Verdicts come only from
  the real model, or the dashboard says so explicitly (including the
  “Backend offline” banner).
- Model binaries are never committed; only `ml/models/registry.json`
  (version, backend actually used, metrics actually measured, file hash)
  is tracked. `train.py` and `baseline_random_forest.py` both update it.
- **Wire-format boundary:** the backend returns `flow_id`/`scored_at`/
  `"ATTACK"` and numeric ids; the dashboard normalizes to `id`/
  `captured_at`/`"attack"` and string ids in `frontend/src/services/api.ts`
  (`normalizeFlow` / `normalizeAlert` / `normalizeScenario` /
  `normalizeScenarioRun`). The WebSocket broadcast carries both shapes
  (flat fields + a dashboard-shaped `flow` object).
- **Frontend hosting split:** the frontend is a static Next.js build
  with no hardcoded backend host — all backend URLs come from
  `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL`. The backend allow-lists
  dashboard origins via `FRONTEND_URL` (CORS).
- **Rate limiting** is in-memory and dependency-free (slowapi is not
  installed): login 30/min, attack/sandbox control 10/min per client IP.
- **Safety gate (non-negotiable):** attacks only target `172.30.0.0/24`
  and only with the operator confirmation `"I OWN THIS SANDBOX"`. The
  three blocked generators (SYN flood, brute force, packet injection)
  were never implemented and must never be implemented by bypassing the
  flag — see `attack-generator/neuroshield_attacks/controller.py`.

## Diagrams

See `docs/diagrams/README.md` — diagrams are produced in Phase 9 from the
implemented system, not drawn from the proposal in advance.
