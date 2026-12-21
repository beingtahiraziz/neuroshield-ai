# Database — NeuroShield AI (PostgreSQL 16)

## Entities (implemented, Phase 5)

- `users` — id, email (unique), username (unique, nullable — the
  `@handle` login accepts email **or** username), password_hash (bcrypt),
  role (admin/instructor/trainee), created_at, updated_at
- `flows` — id, captured_at, src_ip, dst_ip, dst_port, predicted_class,
  confidence, verdict (benign/attack), model_version_id, raw_features
  (JSON, 78 schema-keyed floats)
- `alerts` — id, flow_id (FK), severity (low/medium/high/critical),
  status (new/triaged/resolved), triaged_by, notes, created_at
- `scenarios` — id, name, attack_type, intensity, created_by (FK, nullable),
  created_at, updated_at
- `scenario_runs` — id, scenario_id (FK), started_by (FK, nullable),
  started_at, ended_at, status (running/completed/failed/stopped)
- `model_versions` — id, version, metrics (measured only), file hash, created_at
- `audit_logs` — id, actor_id, action, target, created_at (append-only)

7 tables, created by Alembic migration
`backend/alembic/versions/0001_create_all_tables.py`. The FastAPI lifespan
creates the tables from the models only for the SQLite dev fallback;
PostgreSQL deployments must use `alembic upgrade head`.

## Two stores for flows/alerts — know the difference

Scored flows and alerts live in **two** places by design:

1. **Process-local in-memory stores** (`backend/app/services/
   detection_service.py`, bounded deques) — what `GET /flows` and
   `GET /alerts` read. They hold every verdict scored by this process.
2. **PostgreSQL / SQLite tables** — the same rows are persisted when a DB
   session is available. A DB failure never loses the verdict: the
   request still returns 200 from the in-memory record.

Consequence: restarting the backend clears the list endpoints (the DB
rows remain and are the durable record). Unifying the list endpoints
onto DB reads is Phase 6 work.

On Vercel serverless the database is SQLite in `/tmp` and is
**per-invocation**: flows/alerts persist only while the function
container stays warm, and history resets between cold starts. The
lifespan hook creates the tables and seeds the admin on every cold
start, so the seeded admin always exists.

## Rules

- Migrations are the source of truth: `backend/alembic/versions/`.
- Indexes on `flows.captured_at`, `flows.predicted_class`, `alerts.status`.
- No real-world IPs or personal data — sandbox traffic only.
- Backups: `pg_dump` before any migration on shared data (see deployment doc).
- The `false_positive` triage outcome exists only at the API layer (the
  process-local alert record); there is no DB enum value for it.
