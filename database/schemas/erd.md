# ERD (text) — NeuroShield AI

users 1—* scenario_runs, users 1—* audit_logs, users 1—* alerts (triaged_by)
scenarios 1—* scenario_runs
flows 1—* alerts
model_versions 1—* flows

users(id, email UNIQUE, password_hash, role, created_at)
flows(id, captured_at, dst_port, predicted_class, confidence, verdict, model_version_id FK)
alerts(id, flow_id FK, severity, status, triaged_by FK, notes)
scenarios(id, name, attack_type, intensity, created_by FK, created_at)
scenario_runs(id, scenario_id FK, started_by FK, started_at, ended_at, status)
model_versions(id, version, metrics JSONB, file_hash, created_at)
audit_logs(id, actor_id FK, action, target, created_at) — append-only

Full diagram (UML/ERD image) is produced in Phase 9 from the implemented schema.
