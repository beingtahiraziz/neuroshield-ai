# Changelog

All notable changes to NeuroShield AI will be documented here.
Format follows Keep a Changelog; versioning is SemVer once Phase 5 lands.

## [Unreleased]

### Sandbox generators
- Added bounded SYN, failed SSH login, and fixed marker packet generators behind the sandbox target gate. The API keeps these scenarios unavailable until a Docker execution bridge is verified. Added generator limit tests and captured attacker namespace traffic in the sandbox Compose file.

### Browser Cyber Lab
- Grouped each theater replay's path, attack graphic, nine measured flow factors and local model inference time, model probabilities, target profile and virtual outcome into one workspace. Added eight virtual service profiles and replay speed/volume controls to that view.
- Expanded the theater to fourteen selectable training scenarios: twelve distinct attack narratives across the four trained classes, normal traffic and mixed activity. The evidence panel now displays actual feature values from each synthetic replay.
- Added a no-key, no-backend browser workspace that performs 78-feature MLP inference in a Web Worker, evaluates imported labeled files, saves local sessions and alerts, and exports reports.
- Added a dedicated attack theater with distinct port scan, SYN flood, brute force, packet injection, and normal traffic illustrations. Its target and defensive responses are virtual educational representations of stored synthetic flows.
- Redesigned the public site in the red and black theme and documented the browser workflow and its limits.

### Added
- Phase 4 repository skeleton: full directory tree, Docker/Compose files,
  FastAPI skeleton with working `/health`, Next.js 14 skeleton, ML schema
  (78 CICIDS2017 features), PostgreSQL layout, CI + secret-scanning workflows,
  setup/run/reset/train/export scripts, and documentation set.
- Phase 5 modules: JWT/bcrypt auth with RBAC (admin/instructor/trainee) and
  audit log; SQLAlchemy models (7 tables) + Alembic migration `0001`;
  attack generator (Nmap port scan, benign traffic, PCAP replay) behind the
  sandbox safety gate; ML preprocessing, synthetic data, sklearn MLP fallback
  DNN + RandomForest baseline, inference engine, detection service,
  WebSocket broadcast; Next.js SOC dashboard wired to the real API/WS.
- Phase 5 integration: canonical `WS /ws/live` (mounted in `main.py`);
  real rate limiting (login 30/min, attack/sandbox control 10/min);
  scenario library with CRUD + runs (seeded PortScan, SYNFlood-demo,
  BruteForce-demo, Benign-baseline); flows/alerts search, filter,
  pagination and CSV export; expanded `/health` (DB, model, sandbox,
  uptime); per-flow explanations wired into `POST /flows/score`;
  model registry entries with backend, metrics and artefact hashes;
  CORS allow-list from `FRONTEND_URL`; end-to-end attack-to-alert loop
  test (synthetic flow → score → verdict → WS broadcast → Alert persisted).
- Vercel-ready frontend: `frontend/vercel.json` (Root Directory
  `frontend`), env-driven backend URLs (`NEXT_PUBLIC_API_URL` /
  `NEXT_PUBLIC_WS_URL`, no hardcoded host), frontend/backend wire-format
  normalization (flows, alerts, scenarios, runs), dashboard “Backend
  offline” banner, honest landing/about copy, responsive red/black theme
  polish, `docs/vercel-deployment.md`.
- Fixed the 31 GitHub CI ruff errors (26× B008 via module-level
  dependency singletons, 2× RUF015, S110, plus import/lint cleanup);
  `ruff check`, `black --check` and `mypy` are clean on the backend and
  ESLint/Prettier are clean on the frontend.

### Notes
- The report's 99.23% / 0.992 claim is recorded as a claim to reproduce, not a result.
- Model metrics (1.0 held-out) are measured on labelled synthetic flows
  only and must never be quoted as real detection performance.
- SYN flood, brute force and packet injection are blocked: the generators
  were never implemented and report `unavailable` instead of generating
  traffic. Docker is not installed in the build VM (sandbox endpoints
  return an honest 503 there); TensorFlow could not be installed there
  either, so the DNN runs on the sklearn MLP fallback.
- Test results (2026-12-14, this VM): backend 90 passed, ML 29 passed,
  attack-generator 29 passed, frontend 41 passed + `npm run build` passes;
  live `uvicorn` smoke test verified login, scoring (SYNFlood 0.7334
  ATTACK, persisted, with explanation) and the CORS preflight.
