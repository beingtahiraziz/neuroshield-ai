"""Phase 5 integration: real in-memory rate limiting.

Limits: login 30/min, attack/sandbox control 10/min (per client IP).
The API tests shrink the limits with monkeypatch so the 429 path is
exercised without hammering the real limits.
"""

import pytest

from app.core import rate_limit as rl
from app.models.user import Role
from app.services import sandbox_service
from tests.conftest import auth_headers, login, make_user


def test_fixed_window_blocks_after_limit():
    rl.check_rate_limit("auth_login", "test-key-1")
    assert rl.RATE_LIMITS["auth_login"][0] == 30
    # Fill the window, then the next request is refused.
    for _ in range(rl.RATE_LIMITS["auth_login"][0] - 1):
        rl.check_rate_limit("auth_login", "test-key-1")
    with pytest.raises(Exception) as excinfo:
        rl.check_rate_limit("auth_login", "test-key-1")
    assert excinfo.value.status_code == 429
    assert excinfo.value.headers["Retry-After"]


def test_reset_all_clears_counters():
    for _ in range(5):
        rl.check_rate_limit("attack_control", "test-key-2")
    rl.reset_all()
    for _ in range(rl.RATE_LIMITS["attack_control"][0]):
        rl.check_rate_limit("attack_control", "test-key-2")  # no 429


def test_login_rate_limited_after_small_limit(client, db, admin_user, monkeypatch):
    monkeypatch.setitem(rl.RATE_LIMITS, "auth_login", (2, 60))
    for _ in range(2):
        r = client.post(
            "/api/v1/auth/login",
            json={"identifier": "admin@example.com", "password": "wrong"},
        )
        assert r.status_code == 401
    r = client.post(
        "/api/v1/auth/login",
        json={"identifier": "admin@example.com", "password": "wrong"},
    )
    assert r.status_code == 429, r.text
    assert r.headers.get("Retry-After")


def test_sandbox_control_rate_limited(client, db, monkeypatch):
    monkeypatch.setitem(rl.RATE_LIMITS, "attack_control", (1, 60))
    monkeypatch.setattr(
        sandbox_service, "start", lambda: {"action": "started", "running": True}
    )
    user = make_user(db, "rl-admin@example.com", Role.ADMIN)
    headers = auth_headers(login(client, user.email))
    assert client.post("/api/v1/sandbox/start", headers=headers).status_code == 200
    r = client.post("/api/v1/sandbox/start", headers=headers)
    assert r.status_code == 429, r.text
