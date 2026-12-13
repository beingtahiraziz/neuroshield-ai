"""Test fixtures — Phase 5 auth / models tests.

Everything runs against an in-memory SQLite database; Postgres and
Docker are never required. DATABASE_URL / SECRET_KEY are forced here
BEFORE ``app`` is imported so the app engine never touches a real DB.
"""

import os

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


@pytest.fixture()
def admin_user(db):
    return make_user(db, "admin@example.com", Role.ADMIN)


@pytest.fixture()
def trainee_user(db):
    return make_user(db, "trainee@example.com", Role.TRAINEE)


def login(client, email: str, password: str = "Password123") -> str:
    resp = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
