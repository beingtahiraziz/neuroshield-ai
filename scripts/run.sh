#!/usr/bin/env bash
set -euo pipefail
# Start the backend (Phase 4 skeleton). Full stack: docker compose up --build
cd "$(dirname "$0")/.."
cd backend
exec uvicorn app.main:app --host "${BACKEND_HOST:-0.0.0.0}" --port "${BACKEND_PORT:-8000}"
