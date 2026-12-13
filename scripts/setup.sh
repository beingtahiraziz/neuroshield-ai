#!/usr/bin/env bash
set -euo pipefail
# Phase 4 setup: checks tools, creates backend venv, installs backend deps.
cd "$(dirname "$0")/.."
command -v python3 >/dev/null || { echo "python3 is required"; exit 1; }
command -v docker >/dev/null || echo "warning: docker not found (needed for sandbox/full stack)"
command -v node >/dev/null || echo "warning: node not found (needed for frontend)"
[ -f .env ] || cp .env.example .env
python3 -m venv backend/.venv 2>/dev/null || true
backend/.venv/bin/pip install -q -r backend/requirements.txt || pip install -q -r backend/requirements.txt
echo "Setup done. Edit .env, then: make run-backend"
