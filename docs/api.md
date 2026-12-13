# API Documentation — NeuroShield AI

Base URL (local): `http://localhost:8000`. All v1 routes live under `/api/v1/`.
Interactive docs (FastAPI auto-generated): `/docs` (Swagger UI) and `/redoc`.

## Implemented in Phase 4

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness: `{"status": "ok", "service": "neuroshield-ai"}` |
| GET | `/api/v1/health` | Same, versioned namespace |

## Planned in Phase 5 (not implemented yet)

- `POST /api/v1/auth/login` — JWT login (Admin / Instructor / Trainee)
- `GET /api/v1/flows` — list flows, filter by class/verdict/time
- `GET /api/v1/flows/{id}` — one flow + feature contributions
- `GET /api/v1/alerts` — list alerts; `PATCH /api/v1/alerts/{id}` — triage
- `POST /api/v1/scenarios/{id}/run` — launch a scenario (auth + RBAC + safety gate)
- `POST /api/v1/sandbox/start|stop|reset` — sandbox control
- `WS /ws/live` — live verdict broadcast

Auth: Bearer JWT. RBAC enforced per endpoint (see `backend/app/core/rbac.py`).
Errors use the standard FastAPI shape: `{"detail": "..."}`.
Rate limiting applies to auth and attack-control endpoints.
