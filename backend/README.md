# Backend — NeuroShield AI (FastAPI)

Run: `uvicorn app.main:app --reload --port 8000` — then `GET /health`.

Phase 4: working `/health` + `/api/v1/health` only. All other v1 routers exist
and return HTTP 501 `not_implemented` until Phase 5 — they never return fake data.

Layout: `app/api/v1/` thin routes → `app/services/` business logic →
`app/repositories/` SQL only → `app/models/` SQLAlchemy → PostgreSQL.
Auth/RBAC in `app/core/`. Settings in `app/config.py` (env only, no secrets in code).
