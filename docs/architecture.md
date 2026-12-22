# Architecture — NeuroShield AI

## Design system — dark-navy SOC (current)

The application uses a dark-navy SOC design system. Tokens live in
`frontend/src/styles/tokens.css`:

| Token | Value | Role |
|---|---|---|
| `--bg` / `--bg-2` | `#080A13` / `#0D1020` | Page backgrounds |
| `--surface` / `--surface-2` | `#111426` / `#171A2E` | Cards / raised surfaces |
| `--border` | `#252B45` | Thin 1px borders |
| `--text` / `--text-2` | `#F1F3FA` / `#9299B0` | Primary / secondary text |
| `--accent` / `--accent-hi` | `#4268D5` / `#668BFF` | The one blue accent |
| `--critical` / `--warn` / `--ok` / `--info` | `#EF4444` / `#F5B942` / `#20C997` / `#38BDF8` | Severity and status only — never decoration |

Space Grotesk headings, Inter body, JetBrains Mono for technical strings
(IDs, IPs, log values). Small radii (6px cards, 8px max), no glow, no
gradients. All fonts self-hosted as woff2 (`next/font/local`) — the build
never fetches Google Fonts (a build-time Google Fonts fetch broke CI/Vercel
on 2026-12-14).

## Pipeline (as implemented, Phase 5 + serverless)

Attacker → isolated sandbox → tcpdump (PCAP) → CICFlowMeter / streaming
extractor → 78 features → DNN inference (sklearn MLP, or the pure-stdlib
light engine on Vercel) → FastAPI (REST + 2-second polling; WebSocket only
on the local backend) → PostgreSQL (or SQLite dev fallback; SQLite in
`/tmp` on Vercel serverless) → Next.js SOC dashboard.

Live status of each hop (verified 2026-12-21, this VM):

- **Sandbox / Docker:** not installed here — `GET /sandbox/status`
  returns HTTP 200 with an honest error state (`status: "error"`,
  `docker_available: false`); start/stop/reset return an honest 503.
  Outstanding for Tahir's machine.
- **Attack generator:** port scan (Nmap), benign traffic, PCAP replay
  implemented; SYN flood, brute force, packet injection are blocked
  skeletons that report `unavailable` and never generate traffic.
- **ML:** sklearn MLP DNN + RandomForest baseline, trained on labelled
  synthetic flows (200-flow held-out evaluation, 40 per class — see
  `ml/models/dnn_metrics.json` and `GET /api/v1/score`). The built model
  is sklearn, not TensorFlow: TensorFlow could not be installed here
  (635 MB wheel failed) — the Keras backend is implemented and used
  automatically when TensorFlow imports, but it has never run. All
  metrics are synthetic-only.
- **Backend:** FastAPI, JWT + RBAC, audit log, rate limiting, CORS,
  detection service, WebSocket broadcast (local only) + 2-second polling
  fallback — 116 tests passed and 3 skipped in the current source ZIP.
- **Serverless backend (`api/`):** the FastAPI app re-exported as a Vercel
  Python function; same-origin `/api` via the root `vercel.json` rewrite;
  light-only requirements (no numpy/sklearn/pandas — 250 MB function
  limit); SQLite in `/tmp` is per-invocation, so flow history resets
  between cold starts; WebSockets do not work here. Simulated locally
  (login/scoring/users/triage 200); NOT live — deploy blocked (see
  `docs/vercel-deployment.md`).
- **Frontend:** Next.js 16 / React 19 dashboard, 15 user routes, dark-navy SOC
  design system. Vercel is configured to host the frontend **and** the serverless
  backend (same origin).

## Routes (15 user routes)

`/`, `/about`, `/login`, `/dashboard` and 12 dashboard pages:
`alerts`, `analytics`, `dataset`, `flows`, `model`, `reports`, `sandbox`,
`scenarios`, `settings`, `threats`, `users`. `next build` prerenders these
application routes plus the framework's not-found route.
Full API route table: `docs/api.md`.

## Modules and boundaries

| Module | Owns | Must not own |
|---|---|---|
| `sandbox/` | Isolated network, targets, capture | Detection, UI |
| `attack-generator/` | Traffic generation, safety gate | Detection, persistence |
| `ml/` | Schema, preprocessing, training, inference, registry | HTTP, UI, sandbox control |
| `backend/` | API, auth/RBAC, persistence, WebSocket broadcast, CORS, rate limiting | Model training, packet crafting |
| `api/` | Vercel serverless entry (re-exports the FastAPI app) | ML libraries, business logic |
| `frontend/` | Presentation, API/WS clients, wire-format normalization | Business logic, secrets, hardcoded hosts |
| `database/` | Schema, migrations, seeds | Application code |

## Key decisions

- Keep the proposal stack: FastAPI + Next.js, Docker. The built ML model
  is sklearn MLP (TensorFlow/Keras path exists but never ran).
- PostgreSQL 16 in production; SQLite file fallback for local dev/tests
  only (`DATABASE_URL` unset). Tests always use in-memory SQLite. On
  Vercel serverless, SQLite lives in `/tmp` and is per-invocation.
- One canonical feature schema (`ml/features/schema_78.json`) shared by
  training and live inference, so the two can never drift apart.
- No demo/simulated verdict mode in the product. Verdicts come only from
  the real model, or the dashboard says so explicitly (including the
  "Backend offline" banner).
- Pickle/Keras model binaries are not committed. The DNN's pure-Python weights
  export is tracked for serverless inference. `ml/models/registry.json`
  records the trained backend, measured metrics and artifact metadata;
  `train.py` and `baseline_random_forest.py` update it.
- **Wire-format boundary:** the backend returns `flow_id`/`scored_at`/
  `"ATTACK"` and numeric ids; the dashboard normalizes to `id`/
  `captured_at`/`"attack"` and string ids in `frontend/src/services/api.ts`
  (`normalizeFlow` / `normalizeAlert` / `normalizeScenario` /
  `normalizeScenarioRun`). The WebSocket broadcast carries both shapes
  (flat fields + a dashboard-shaped `flow` object). The flow wire shape
  has **no protocol field** — the dashboard must not display one.
- **Frontend hosting:** the frontend is a Next.js build with no hardcoded
  backend host — all backend URLs come from `NEXT_PUBLIC_API_URL` /
  `NEXT_PUBLIC_WS_URL`, or from same-origin relative requests when both
  are unset (the Vercel serverless default). The backend allow-lists
  dashboard origins via `FRONTEND_URL` (CORS).
- **Live feed:** the dashboard tries the WebSocket (`/ws/live`) while
  signed in, then falls back to REST polling every 2 s
  (`src/lib/livePoll.ts`, `POLL_INTERVAL_MS = 2000`, max 200 verdicts).
  On Vercel serverless there is no WebSocket — polling only. While the
  API is unreachable the status stays `unavailable` and the UI says so —
  no simulated verdicts.
- **Rate limiting** is in-memory and dependency-free (slowapi is not
  installed): login 30/min, attack/sandbox control 10/min per client IP.
- **Safety gate (non-negotiable):** attacks only target `172.30.0.0/24`
  and only with the operator confirmation `"I OWN THIS SANDBOX"`. The
  three blocked generators (SYN flood, brute force, packet injection)
  were never implemented and must never be implemented by bypassing the
  flag — see `attack-generator/neuroshield_attacks/controller.py`.
- **External APIs: none.** The product uses no external API and needs no
  API key. The Settings "External services & API keys" card renders from
  the inventory in `frontend/src/lib/externalServices.ts` (empty list);
  any future free key is entered in the Settings UI and stored
  client-side in localStorage only — never in backend code, the repo, or
  env files.

## Diagrams

See `docs/diagrams/README.md` — diagrams are produced from the
implemented system, not drawn from the proposal in advance.
