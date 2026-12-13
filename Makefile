.PHONY: setup run run-backend run-frontend test-backend lint format sandbox-up sandbox-down reset-sandbox
setup: ; ./scripts/setup.sh
run: run-backend
run-backend: ; cd backend && uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
run-frontend: ; cd frontend && npm run dev
test-backend: ; cd backend && python -m pytest -q
lint: ; cd backend && ruff check app tests && black --check app tests; cd ../frontend && npx eslint . || true
format: ; cd backend && black app tests && ruff check --fix app tests; cd ../frontend && npx prettier --write .
sandbox-up: ; docker compose -f sandbox/docker-compose.sandbox.yml up -d
sandbox-down: ; docker compose -f sandbox/docker-compose.sandbox.yml down
reset-sandbox: ; ./scripts/reset-sandbox.sh
