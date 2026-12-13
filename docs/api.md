# API Documentation — NeuroShield AI

Base URL (local): `http://localhost:8000`. All v1 routes live under `/api/v1/`.
Interactive docs (FastAPI auto-generated): `/docs` (Swagger UI) and `/redoc`.
WebSocket live feed: `ws://localhost:8000/ws/live` (canonical path — **not**
`/api/v1/ws/live`).

Auth: Bearer JWT (`POST /api/v1/auth/login`). RBAC roles: `admin`,
`instructor`, `trainee`. Errors use the standard FastAPI shape:
`{"detail": "..."}`. Rate limiting: login 30/min, attack/sandbox control
10/min per client IP (HTTP 429 with a `Retry-After` header).

## Wire format — read this first

The backend returns **snake_case records with backend field names**;
the dashboard client normalizes them (`frontend/src/services/api.ts`):

| Backend field | Dashboard field |
|---|---|
| `flow_id` / `scored_at` / verdict `"ATTACK"` / `"BENIGN"` | `id` / `captured_at` / verdict `"attack"` / `"benign"` |
| `alert_id` | `id` |
| numeric scenario/run `id` | string `id` |

List envelopes carry both conventions: `{"flows": [...], "items": [...],
"count": n, "total": n}` (same for alerts and scenarios).

## Health

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Full status: `status`, `service`, `uptime_seconds`, `db` (real `SELECT 1`, scheme only — never credentials), `model` (artefacts present, backend, version, data_source, `loaded_in_process`), `sandbox` (docker availability). |
| GET | `/api/v1/health` | Same document, versioned namespace. |

## Auth

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/login` | — (rate-limited) | `{email, password}` → `{access_token, token_type: "bearer"}`. Failures are audit-logged without leaking whether the email exists. |
| POST | `/api/v1/auth/register` | admin | Create a user (default role `trainee`). 409 on duplicate email. |
| GET | `/api/v1/auth/me` | any role | Current user's profile. |

The first admin is seeded from `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars
(see `backend/app/db/seed.py`).

## Flows (detection)

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/flows/score` | — | Score one 78-feature flow (`features` list or `feature_dict`). Returns predicted class, confidence, probabilities, verdict, model/backend/version/data_source, the created `alert` (or `null`), `persisted`/`db_flow_id`, and `explanation` (top 5 contributing features with method, or an explicitly empty explanation when none could be computed). 503 when no trained model exists (never a fake verdict), 422 on a malformed row. |
| GET | `/api/v1/flows` | — | List scored flows. Filters: `predicted_class` (alias `class`), `verdict`, `dst_port`, `search` (flow id / IPs / class substring), `from`/`to` (`scored_at` bounds), `limit`/`offset`. |
| GET | `/api/v1/flows/export` | — | Same filters as the list; downloads the flows as CSV. |
| GET | `/api/v1/flows/{flow_id}` | — | One scored flow, including its explanation. 404 when unknown. |

Scored flows are also persisted to the `flows` table when a DB session is
available; a DB failure never loses the verdict (in-memory record + 200).

## Alerts

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/alerts` | — | List alerts. Filters: `status`, `severity`, `predicted_class` (alias `class`), `search`, `limit`/`offset`. |
| GET | `/api/v1/alerts/export` | — | Same filters; downloads the alerts as CSV. |
| GET | `/api/v1/alerts/{alert_id}` | — | One alert. 404 when unknown. |
| POST | `/api/v1/alerts/{alert_id}/triage` | — | `{status: new\|triaged\|resolved\|false_positive, notes?, triaged_by?}`. 422 on an invalid status, 404 when unknown. |

Alerts are created by the detection service only from a real scored
verdict (attack class, confidence ≥ 0.8 by default).

## Scenarios

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/scenarios` | any role | Seeded library (auto-seeded on first list): PortScan (available), SYNFlood-demo (blocked), BruteForce-demo (blocked), Benign-baseline (available). Each entry reports `available` + `availability_note`. |
| POST | `/api/v1/scenarios` | admin, instructor | Create a scenario `{name, attack_type, intensity 1-10}`. 422 on an unknown `attack_type`. |
| GET | `/api/v1/scenarios/{id}` | any role | One scenario. |
| GET | `/api/v1/scenarios/{id}/runs` | any role | Runs of a scenario (`limit`/`offset`). |
| POST | `/api/v1/scenarios/{id}/run` | admin, instructor (rate-limited) | Launch a run. Body: `{intensity?, duration_seconds? (1-300), target? (default 172.30.0.10), confirmation?}`. The `confirmation` must be exactly `"I OWN THIS SANDBOX"` (403 otherwise); the target must be inside `172.30.0.0/24` (422 otherwise). Blocked attack types return a run with status `failed` and a dispatch record with status `"unavailable"` — no traffic is ever generated for them. |
| DELETE | `/api/v1/scenarios/{id}` | admin | Delete a scenario (runs cascade). 204. |

## Sandbox

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/sandbox/status` | any role | Current sandbox state from `docker compose ps`. 503 when Docker is not installed. |
| POST | `/api/v1/sandbox/start` | admin, instructor (rate-limited) | `docker compose up -d`. 503 when Docker is missing. |
| POST | `/api/v1/sandbox/stop` | admin, instructor (rate-limited) | `docker compose down`. 503 when Docker is missing. |
| POST | `/api/v1/sandbox/reset` | admin, instructor (rate-limited) | `down` then `up -d`. 503 when Docker is missing. |

## WebSocket — `WS /ws/live`

Connect (no auth in this phase) and send `{"type": "ping"}` → `{"type": "pong"}`.
Every scored flow is broadcast immediately as:

```json
{
  "type": "verdict",
  "flow_id": "...", "scored_at": "...",
  "predicted_class": "SYNFlood", "confidence": 0.73,
  "verdict": "ATTACK", "model_version": "v0.1.0-synthetic",
  "alert": { "..." },
  "explanation": { "method": "...", "top_features": ["..."] },
  "flow": {
    "id": "...", "captured_at": "...", "dst_port": 80,
    "predicted_class": "SYNFlood", "confidence": 0.73,
    "verdict": "attack"
  }
}
```

The `flow` object is the dashboard-shaped copy (lowercase verdict); the
flat fields are the backend shape. The frontend accepts either.

## CORS

Browser calls are allowed only from origins in the backend's
`FRONTEND_URL` env var (comma-separated). Local dev:
`http://localhost:3000`. A Vercel deployment must be added there (see
`docs/vercel-deployment.md`).
