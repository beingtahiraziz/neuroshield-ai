# Database — NeuroShield AI (PostgreSQL 16)

## Entities (Phase 5 models)

- `users` — id, email (unique), password_hash, role (admin/instructor/trainee), created_at
- `flows` — id, captured_at, src/dst (sandbox IPs only), dst_port, predicted_class,
  confidence, verdict (benign/attack), model_version_id, raw feature row reference
- `alerts` — id, flow_id (FK), severity, status (new/triaged/resolved), triaged_by, notes
- `scenarios` — id, name, attack_type, intensity, created_by, created_at
- `scenario_runs` — id, scenario_id (FK), started_by, started_at, ended_at, status
- `model_versions` — id, version, metrics (measured only), file hash, created_at
- `audit_logs` — id, actor_id, action, target, created_at (append-only)

## Rules

- Migrations are the source of truth: `backend/alembic/versions/`.
- Indexes on `flows.captured_at`, `flows.predicted_class`, `alerts.status`.
- No real-world IPs or personal data — sandbox traffic only.
- Backups: `pg_dump` before any migration on shared data (see deployment doc).
