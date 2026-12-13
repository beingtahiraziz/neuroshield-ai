# Architecture — NeuroShield AI

## Pipeline

Attacker → isolated sandbox → tcpdump (PCAP) → CICFlowMeter / streaming
extractor → 78 features → DNN inference → FastAPI (REST + WebSocket) →
PostgreSQL → Next.js SOC dashboard.

## Modules and boundaries

| Module | Owns | Must not own |
|---|---|---|
| `sandbox/` | Isolated network, targets, capture | Detection, UI |
| `attack-generator/` | Traffic generation, safety gate | Detection, persistence |
| `ml/` | Schema, preprocessing, training, inference | HTTP, UI, sandbox control |
| `backend/` | API, auth/RBAC, persistence, WebSocket broadcast | Model training, packet crafting |
| `frontend/` | Presentation, API/WS clients | Business logic, secrets |
| `database/` | Schema, migrations, seeds | Application code |

## Key decisions (approved Phase 2)

- Keep the proposal stack: FastAPI + Next.js, TensorFlow/Keras, Docker.
- PostgreSQL 16 added — no database was specified in the proposal/report.
- One canonical feature schema (`ml/features/schema_78.json`) shared by
  training and live inference, so the two can never drift apart.
- No demo/simulated verdict mode in the product. Verdicts come only from
  the real model, or the dashboard says so explicitly.
- Model binaries are never committed; only `ml/models/registry.json`
  (version, metrics actually measured, file hash) is tracked.

## Diagrams

See `docs/diagrams/README.md` — diagrams are produced in Phase 9 from the
implemented system, not drawn from the proposal in advance.
