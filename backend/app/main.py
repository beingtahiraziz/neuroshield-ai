"""FastAPI entry point — Phase 4: /health only, plus versioned v1 routers.

Phase 5 adds a lifespan hook: on startup, with the SQLite dev fallback
only, tables are created from the models (``create_all``) so local dev
works without running migrations; PostgreSQL deployments MUST use
Alembic migrations (``alembic upgrade head``) — see docs/database.md.
The admin seed runs on every startup (no-op unless ADMIN_EMAIL /
ADMIN_PASSWORD are set and the admin does not exist yet).

CORS: the dashboard is a browser app that may be hosted on a different
origin (e.g. Vercel) from this API. Allowed origins come from the
FRONTEND_URL env var (comma-separated list; see .env.example) — never
``*`` with credentials. Local dev default is the Next.js dev server.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import alerts, auth, flows, health, sandbox, scenarios, score
from app.api.v1.health import get_health_status
from app.config import settings
from app.db.base import Base
from app.db.seed import seed_admin
from app.db.session import SessionLocal, engine, is_sqlite, resolve_database_url
from app.websockets.live import router as live_router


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

# Browser dashboard (local dev server or Vercel) calling this API from
# another origin. Origins are allow-listed from FRONTEND_URL only.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.frontend_url.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["health"])
def health_root() -> dict:
    return get_health_status()


# Canonical WebSocket feed: /ws/live (mounted at the root, no /api/v1 prefix).
app.include_router(live_router)


for router in (
    health.router,
    auth.router,
    flows.router,
    alerts.router,
    scenarios.router,
    sandbox.router,
    score.router,
):
    app.include_router(router, prefix="/api/v1")
