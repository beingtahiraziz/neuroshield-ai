"""FastAPI entry point — Phase 4: /health only, plus versioned v1 routers.

Phase 5 adds a lifespan hook: on startup, with the SQLite dev fallback
only, tables are created from the models (``create_all``) so local dev
works without running migrations; PostgreSQL deployments MUST use
Alembic migrations (``alembic upgrade head``) — see docs/database.md.
The admin seed runs on every startup (no-op unless ADMIN_EMAIL /
ADMIN_PASSWORD are set and the admin does not exist yet).
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.v1 import alerts, auth, flows, health, sandbox, scenarios
from app.db.base import Base
from app.db.seed import seed_admin
from app.db.session import SessionLocal, engine, is_sqlite, resolve_database_url


@asynccontextmanager
async def lifespan(app: FastAPI):
    if is_sqlite(resolve_database_url()):
        # Local dev / tests only — production (Postgres) uses Alembic.
        Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_admin(db)
    yield


app = FastAPI(
    title="NeuroShield AI",
    version="0.1.0",
    description="Neural-Net Intrusion Detection Sandbox — Phase 4 skeleton",
    lifespan=lifespan,
)


@app.get("/health", tags=["health"])
def health_root() -> dict:
    return {"status": "ok", "service": "neuroshield-ai"}


for router in (
    health.router,
    auth.router,
    flows.router,
    alerts.router,
    scenarios.router,
    sandbox.router,
):
    app.include_router(router, prefix="/api/v1")
