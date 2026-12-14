"""Seed tests: admin upsert from env vars, username support, password refresh."""

import pytest

from app.config import settings
from app.core.security import verify_password
from app.db.seed import seed_admin
from app.models.user import Role


@pytest.fixture()
def _seed_env(monkeypatch):
    """Start each test with a blank seed config, restored afterwards."""

    def _set(**kwargs):
        for key in ("admin_email", "admin_password", "admin_username"):
            monkeypatch.setattr(settings, key, kwargs.get(key))

    return _set


def test_seed_creates_admin_with_username_only(db, _seed_env):
    _seed_env(
        admin_email=None, admin_password="Password123", admin_username="@Tahir123"
    )
    admin = seed_admin(db)
    assert admin is not None
    assert admin.role == Role.ADMIN
    assert admin.username == "@Tahir123"
    assert admin.email == "tahir123@neuroshield.local"
    assert verify_password("Password123", admin.password_hash)


def test_seed_requires_password(db, _seed_env):
    _seed_env(
        admin_email="a@example.com", admin_password=None, admin_username="@Tahir123"
    )
    assert seed_admin(db) is None


def test_seed_updates_password_when_env_changes(db, _seed_env):
    _seed_env(
        admin_email="a@example.com", admin_password="Password123", admin_username=None
    )
    admin = seed_admin(db)
    assert verify_password("Password123", admin.password_hash)
    _seed_env(
        admin_email="a@example.com",
        admin_password="NewPassword456",
        admin_username=None,
    )
    updated = seed_admin(db)
    assert updated.id == admin.id
    assert verify_password("NewPassword456", updated.password_hash)
    assert not verify_password("Password123", updated.password_hash)


def test_seed_updates_username_when_env_changes(db, _seed_env):
    _seed_env(
        admin_email="a@example.com", admin_password="Password123", admin_username="@Old"
    )
    admin = seed_admin(db)
    assert admin.username == "@Old"
    _seed_env(
        admin_email="a@example.com", admin_password="Password123", admin_username="@New"
    )
    updated = seed_admin(db)
    assert updated.id == admin.id
    assert updated.username == "@New"
