"""Test fixtures — Phase 5 auth / models tests.

Everything runs against an in-memory SQLite database; Postgres and
Docker are never required. DATABASE_URL / SECRET_KEY are forced here
BEFORE ``app`` is imported so the app engine never touches a real DB.
"""

import csv
import io
import os
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "phase5-test-secret-key-not-a-real-secret"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.security import hash_password
from app.db.base import Base
from app.dependencies import get_db
from app.main import app
from app.models.user import Role, User
from app.services import detection_service

REPO_ROOT = Path(__file__).resolve().parents[2]
SYNTHETIC_CSV = REPO_ROOT / "ml" / "data" / "synthetic_flows.csv"
MODELS_DIR = REPO_ROOT / "ml" / "models"

TEST_ENGINE = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSession = sessionmaker(bind=TEST_ENGINE, autoflush=False, autocommit=False)


@pytest.fixture()
def db():
    """Fresh in-memory schema per test, yielded as a session."""
    Base.metadata.create_all(bind=TEST_ENGINE)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=TEST_ENGINE)


def make_user(db, email: str, role: Role, password: str = "Password123") -> User:
    user = User(email=email, password_hash=hash_password(password), role=role)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@pytest.fixture()
def client(db):
    """TestClient with get_db overridden to the in-memory test session."""

    def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    """Rate-limit counters never leak across tests (all TestClient calls
    share the client IP ``testclient``)."""
    from app.core.rate_limit import reset_all

    reset_all()
    yield
    reset_all()


@pytest.fixture()
def admin_user(db):
    return make_user(db, "admin@example.com", Role.ADMIN)


@pytest.fixture()
def trainee_user(db):
    return make_user(db, "trainee@example.com", Role.TRAINEE)


def login(client, identifier: str, password: str = "Password123") -> str:
    resp = client.post(
        "/api/v1/auth/login", json={"identifier": identifier, "password": password}
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def authed(client, admin_user):
    """Authorization headers for the test admin user.

    POST /flows/score and POST /alerts/{id}/triage require an
    authenticated user (any role) since the 2026-12-21 review fixes
    (F-1/F-2); tests that score flows use this fixture instead of
    posting bare.
    """
    return auth_headers(login(client, admin_user.email))


# --- Detection fixtures (shared by unit + integration tests) --------
# These used to live in tests/unit/conftest.py, which meant integration
# tests could not use score_row / model_available. They belong here so
# every backend test can score synthetic flows.


@pytest.fixture(scope="session")
def synthetic_rows():
    # The CSV is gitignored (ml/data/), so a fresh clone / CI runner does
    # not have it. Generate it on demand from the labelled-synthetic
    # generator (1000 rows, seed 42) instead of failing with
    # FileNotFoundError — tests must be self-sufficient on any checkout.
    if not SYNTHETIC_CSV.exists():
        from ml.data.generate_synthetic import generate

        generate(out=SYNTHETIC_CSV)
    text = SYNTHETIC_CSV.read_text(encoding="utf-8").split("\n", 1)[1]
    rows = list(csv.DictReader(io.StringIO(text)))
    keys = [k for k in rows[0] if k not in ("label", "data_source")]
    return rows, keys


@pytest.fixture()
def score_row(synthetic_rows):
    """Return a callable: label -> 78-float feature list (schema order)."""
    rows, keys = synthetic_rows

    def _row(label: str) -> list[float]:
        row = next(r for r in rows if r["label"] == label)
        return [float(row[k]) for k in keys]

    return _row


@pytest.fixture(scope="session")
def model_available():
    has_dnn = (
        (MODELS_DIR / "neuroshield_dnn.pkl").exists()
        or (MODELS_DIR / "neuroshield_dnn.keras").exists()
        or (MODELS_DIR / "neuroshield_dnn_weights.json").exists()
    )
    if not has_dnn:
        pytest.skip(
            "no trained DNN artefacts in ml/models — run `python -m ml.train` first"
        )


@pytest.fixture()
def clean_detection_state():
    """Isolate each test from scored flows / alerts of other tests."""
    detection_service.reset_engine()
    detection_service._recent_flows.clear()
    detection_service._alerts.clear()
    yield
    detection_service.reset_engine()
    detection_service._recent_flows.clear()
    detection_service._alerts.clear()
