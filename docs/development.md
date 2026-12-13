# Development Guide — NeuroShield AI

## Setup

```bash
./scripts/setup.sh   # creates backend venv, installs backend deps, checks Node/Docker
```

## Backend

```bash
cd backend && python -m pytest -q
uvicorn app.main:app --reload --port 8000
```

Style: Ruff + Black, type hints, mypy. No business logic in route handlers —
put it in `app/services/`; no SQL in services — put it in `app/repositories/`.

## Frontend

```bash
cd frontend && npm install && npm run dev   # http://localhost:3000
```

TypeScript strict, ESLint + Prettier. UI in `src/components/`, feature logic
in `src/features/`, API calls only via `src/services/`.

## ML

```bash
./scripts/train-model.sh   # Phase 5: downloads/prepares CICIDS2017, trains, evaluates
```

Training data is never committed. See `ml/data/README.md`.
