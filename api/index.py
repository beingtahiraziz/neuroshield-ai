"""Vercel serverless entry point — exposes the FastAPI app as ``app``.

Vercel's Python runtime imports this module and serves the ``app`` ASGI
variable. The FastAPI application itself lives in ``backend/app/main.py``;
this file only fixes up ``sys.path`` so the ``app`` and ``ml`` packages
are importable from the repo root, then re-exports the application.

Honest limits on Vercel serverless (do not paper over):
- SQLite lives in /tmp and is per-invocation: flows/alerts persist only
  while the function container stays warm. The lifespan hook in
  backend/app/main.py runs ``create_all`` + ``seed_admin`` on startup,
  so the seeded admin always exists on a cold start.
- WebSockets do NOT work on Vercel serverless: the /ws/live feed will
  not stream here (the dashboard must degrade to polling).
- Docker/sandbox control stays honestly unavailable (no Docker daemon).
- The app import chain must stay ML-free: ``backend/app/services/
  detection_service.py`` imports the sklearn engine lazily and falls
  back to the pure-stdlib light engine (``ml/inference/light_engine.py``,
  weights in ``ml/models/neuroshield_dnn_weights.json``) when
  numpy/sklearn cannot be imported, so this function starts with the
  light requirements in ``api/requirements.txt``. This file itself
  imports no ML libs.
"""

import os
import sys
from pathlib import Path

# Repo root is the parent of api/; backend/ holds the ``app`` package,
# and the repo root holds the top-level ``ml`` package.
_REPO_ROOT = Path(__file__).resolve().parent.parent
_BACKEND_DIR = _REPO_ROOT / "backend"

for _p in (str(_REPO_ROOT), str(_BACKEND_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)

# Vercel functions can write only to /tmp. Preserve an explicitly configured
# database URL (including a durable external database) when one is supplied.
os.environ.setdefault("DATABASE_URL", "sqlite:////tmp/neuroshield.db")

# A public deployment must never issue JWTs with the development fallback key.
if os.environ.get("VERCEL") and (
    not os.environ.get("SECRET_KEY")
    or os.environ["SECRET_KEY"] == "change-me-in-env"
):
    raise RuntimeError("SECRET_KEY must be configured for Vercel deployment")

from app.main import app  # sys.path and serverless defaults must be set first

__all__ = ["app"]
