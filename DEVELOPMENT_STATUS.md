# NeuroShield AI — Development Milestones

**Last updated:** 2026-12-22 (local verification)
**Working copy:** `D:\neuroshield-ai-main\neuroshield-ai-main`, originally a GitHub ZIP.
**GitHub status:** commits `1d5086b` and `731cee6` pushed to `main` under separate authorizations; Vercel deployed both. A local CI test correction awaits separate push authorization.

This tracker replaces the prior status snapshot as the active work plan. The
ZIP contains extensive implementation and historical verification notes from
2026-12-21. Those notes are useful context, but their test counts and sign-off
are not treated as verification of this extracted copy or this environment.

## Milestone plan

| # | Milestone | Acceptance evidence | Status |
|---|---|---|---|
| 1 | Repository audit and baseline | Inspect architecture, routes, data flow, security, build configuration, docs and existing tests; record blockers and known limits | IN PROGRESS — architecture and key integration paths reviewed; remaining page-by-page and security audit pending |
| 2 | Architecture and design consistency | Preserve the existing architecture; correct verified drift and address high-value maintainability issues | IN PROGRESS — stale API/app descriptions corrected; source-only model inference gap fixed; frontend security migration completed |
| 3 | Frontend and SOC workflows | Existing routes render, navigation and core flows work, data is real or clearly labelled, responsive states are verified | VERIFIED LOCAL — 109 tests, TypeScript, lint and Next.js 16 production build pass; 390 px route and mobile navigation checks pass with the backend offline |
| 4 | Backend, security and integration | API behavior, auth/RBAC, validation, error handling and frontend integration verified by tests or local requests | VERIFIED BASELINE — 116 passed, 3 skipped; Ruff clean; auth, API and inference covered by suite |
| 5 | ML and monitoring | Model/data provenance remains honest; preprocessing, inference and monitoring behavior verified; no fabricated real-data result | PARTIAL — ML suite 30 passed, 3 skipped; included light weights used as the sklearn MLP export; CICIDS2017 data absent |
| 6 | Verification and independent QA | Available suites/builds run; failures fixed; remaining limitations recorded with evidence | PARTIAL — all locally available suites/builds pass; browser check confirms honest offline states on homepage, dashboard and scenarios |
| 7 | Documentation and handoff | README and this tracker reflect implementation; final audit summary lists actual changes and test results | IN PROGRESS — deployment result and CI failure recorded; a formatting follow-up is local only |

## Verified changes in this work session

- `backend/app/main.py`: removed the obsolete “Phase 4 skeleton” description
  from the app metadata and module docstring. The app registers current v1
  routers including score, sandbox, flows and alerts.
- `frontend/src/services/api.ts`: updated the `/api/v1/score` comment to match
  the implemented recorded-metrics endpoint and its data-source labeling.
- Frontend dependency/security migration: upgraded both root and frontend
  Next.js pins to 16.5.3, React/React DOM to 19.3.1, Recharts to 3.11.3,
  Vitest to 5.1.2, Vite to 8.4.5, and ESLint plus its Next config to the
  current compatible release line. Updated the lockfile, ESLint flat config,
  and Vitest ESM config; Next 16's build updated TypeScript config defaults.
- Updated three Recharts tooltip formatters for Recharts 3's nullable values.
- Updated stale frontend contract comments and user-facing “Phase 5” labels;
  corrected the Flow table comment to describe its current client-side scope.
- `backend/app/services/detection_service.py`: when the sklearn pickle is
  absent from a source archive, use the included light-weights JSON export of
  the sklearn MLP. Missing or invalid weights still produce an honest 503.
- `backend/app/api/v1/health.py`: health now recognizes the bundled light
  weights as an available DNN artefact.
- Backend and ML tests now account for source archives omitting generated
  pickle/Keras files. Tests still verify the registry provenance and validate
  the included light-weights document; no test claims real CICIDS2017 results.
- `frontend/src/lib/simulation.ts`: aligned the guided walkthrough with the
  documented 2-second polling behavior on serverless hosting.
- `api/index.py`: set the serverless SQLite default to `/tmp/neuroshield.db`
  before importing the backend; an explicitly configured `DATABASE_URL` still
  takes precedence. This matches the documented writable Vercel path.
- `frontend/.env.example`: made the normal same-origin Vercel setup explicit
  and left local API/WebSocket overrides as commented examples.

## Environment verification

The following commands were attempted from the project directories on
2026-12-22:

| Check | Result |
|---|---|
| Backend `python -m pytest tests -q` | PASS: 116 passed, 3 skipped (2026-12-22); 3 dependency deprecation warnings |
| ML `PYTHONPATH=. python -m pytest ml/tests -q` | PASS: 30 passed, 3 skipped (2026-12-22); 1 pytest deprecation warning |
| Attack generator `python -m pytest tests -q` | PASS: 29 passed (2026-12-22); 1 pytest deprecation warning |
| Frontend `npm test` | PASS: 109 passed across 12 files (2026-12-22; Vitest 5.1.2) |
| Frontend `npx tsc --noEmit` | PASS (2026-12-22; React 19 / Recharts 3) |
| Frontend `npm run lint` | PASS: no ESLint warnings or errors (2026-12-22; ESLint 9 flat config) |
| Frontend `npm run build` | PASS: production build and all 15 app routes generated (2026-12-22; Next 16.5.3) |
| Backend `ruff check app tests` | PASS (2026-12-22) |
| Frontend `npm audit --audit-level=high` | PASS: 0 vulnerabilities in the final dependency tree (2026-12-22) |

Dependencies were installed locally from the existing frontend lockfile and
Python requirement files. The frontend manifest and lockfile were updated as
part of the security migration. TensorFlow was excluded from Python
installation. Git metadata was restored from a fresh clone of the public
repository without replacing the working files.

## Audit findings (verified in this checkout)

- The architecture is already modular: Next.js app routes and reusable
  components, a versioned FastAPI API, SQLAlchemy persistence, separate ML
  preprocessing/inference modules, and a safety-gated attack generator.
- API scoring requires authentication; the backend tests cover scoring,
  alert triage, validation, DB persistence, and error paths.
- The bundle contains `neuroshield_dnn_weights.json` but intentionally omits
  `.pkl`, `.joblib`, and `.keras` files. Before this work, the normal local
  backend path selected sklearn and returned 503 because it only searched for
  pickle/Keras files; the Vercel light path was unaffected. The fallback now
  uses the shipped weights for the existing sklearn MLP.
- `ml/models/registry.json` records synthetic evaluation and refers to model
  binaries excluded from the archive. Its current test contract had assumed
  those files were present and that an installed TensorFlow package changed
  the trained backend; tests now reflect the actual model provenance.
- The source ZIP initially had no `.git` directory. Git history was restored
  from the public remote at `8721698`; 42 actual changed files were prepared
  on the local `codex/neuroshield-local-upgrade` branch. No push has been made.
- Docker is not available in this environment. No sandbox or external
  security test was run.
- The production Next.js server was opened locally in a browser. Homepage,
  dashboard and scenarios rendered; after health polling, the dashboard and
  scenario steps explicitly reported the unavailable backend. No fabricated
  live data was shown. The serverless deployment itself was not exercised.
- At a 390 px browser viewport, threats, flows, alerts, analytics, scenarios,
  sandbox, model, dataset, login and about rendered without horizontal page
  overflow. The dashboard mobile menu opened, navigated to Threats, and
  closed. This checks navigation and overflow, not every visual detail.
- The serverless entry point import was checked with `DATABASE_URL` unset and
  with an explicit SQLite URL; both resolved to the expected value. This is
  an import/configuration check, not a Vercel cold start.
- GitHub `main` accepted push `8721698..1d5086b`. Vercel reported deployment
  success and the live `/api/v1/health` and `/api/v1/score` returned JSON 200.
  The former reported bundled model weights. Root `/health` returned 404,
  which is expected because the Vercel rewrite exposes `/api/v1/health`.
- GitHub Security passed. CI failed `black --check` on five backend files.
  Black reformatted those files locally; `black --check` and Ruff then passed.
  Backend tests also passed (116 passed, 3 skipped). The live login route
  returned the expected 401 for a nonexistent account. Commit `731cee6`
  pushed this correction; frontend CI and GitHub Security passed, and Vercel
  deployed it successfully.
- The second CI run failed one test because CI trains a sklearn pickle before
  pytest, while the test patched only the light engine. The test now forces
  the light engine it patches. With a locally trained sklearn pickle present,
  the targeted test and all 119 backend tests pass. This test correction is
  committed locally only.

## Known project limits carried forward

- ML metrics documented by the project are synthetic-only; the report's
  99.23% figure has not been reproduced on real CICIDS2017 data.
- Docker sandbox runtime has not been verified live.
- The implemented traffic generator is limited; unsupported attack types must
  remain reported as unavailable.
- Vercel serverless uses polling and has no WebSocket support; SQLite state in
  `/tmp` is ephemeral.
- The Vercel entry point now refuses to start with a missing or development
  JWT signing key. Both reject and accept import paths were checked locally;
  a live cold start is still unverified.
- Tahir separately authorized pushes for `1d5086b` and `731cee6`.
  A further push requires new authorization under the one-push rule.
- Next.js 16 supports React 19; React 18 is deprecated on that release line.
  This work upgrades React and Recharts together and verifies build, tests,
  types and lint. The Next.js migration has been tested locally but the live
  Vercel deployment reported success for the pushed commit; live versioned
  API endpoints returned JSON 200.
- The React Hooks compiler lint rule `react-hooks/set-state-in-effect` is
  disabled in the new ESLint flat config because the existing dashboard uses
  effects to load/reconcile async API state. Other configured Next/React lint
  rules are active. A future external-store/derived-state refactor can remove
  this exception.

## Next work

1. Complete the focused frontend, backend, ML and security audit against
   source and docs; review remaining historical phase comments for accuracy.
2. Verify the Docker sandbox on a Docker-enabled host and real-data evaluation
   when CICIDS2017 is available; neither input exists in this environment.
3. Complete the local CI formatting correction, then push and verify CI only
   with a new one-push authorization. The deployed API routes answer, but
   authenticated end-to-end operation and Docker remain unverified.
4. Re-run relevant suites after any further code changes and update this
   tracker with actual outputs.
5. Provide a final change report. Keep all work local to this extracted folder;
   do not push to GitHub without explicit authorization.
