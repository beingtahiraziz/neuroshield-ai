"""Phase 5 auth tests: hashing, JWT round-trip, login, RBAC denial."""

from datetime import UTC, datetime, timedelta

import pytest
from jose import jwt

from app.config import settings
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.models.audit_log import AuditLog
from tests.conftest import auth_headers, login

# --- password hashing -------------------------------------------------------


def test_hash_password_verifies_correct_password():
    hashed = hash_password("correct horse battery staple")
    assert hashed != "correct horse battery staple"
    assert verify_password("correct horse battery staple", hashed) is True


def test_hash_password_rejects_wrong_password():
    hashed = hash_password("right-password")
    assert verify_password("wrong-password", hashed) is False


def test_hash_password_is_salted():
    assert hash_password("same-password") != hash_password("same-password")


def test_verify_password_malformed_hash_returns_false():
    assert verify_password("anything", "not-a-bcrypt-hash") is False


def test_hash_password_rejects_over_72_bytes():
    with pytest.raises(ValueError):
        hash_password("x" * 73)


# --- JWT round-trip ----------------------------------------------------------


def test_jwt_round_trip_preserves_subject_and_role():
    token = create_access_token(subject="42", role="instructor")
    claims = decode_access_token(token)
    assert claims["sub"] == "42"
    assert claims["role"] == "instructor"
    assert "exp" in claims


def test_jwt_tampered_token_rejected():
    """Tamper with the signature bytes themselves (not the encoded text).

    The old version replaced the last two base64url characters of the
    signature — but those can be padding bits, so the decoded signature
    sometimes did not change at all and the token still verified. Flipping
    a bit in the decoded signature bytes and re-encoding guarantees the
    signature always changes.
    """
    import base64

    token = create_access_token(subject="1", role="admin")
    header, payload, signature = token.split(".")
    sig_bytes = bytearray(base64.urlsafe_b64decode(signature + "=="))
    sig_bytes[0] ^= 0x01
    tampered_signature = base64.urlsafe_b64encode(bytes(sig_bytes)).decode().rstrip("=")
    tampered = f"{header}.{payload}.{tampered_signature}"
    assert tampered != token
    with pytest.raises(ValueError):
        decode_access_token(tampered)


def test_jwt_expired_token_rejected():
    expired = jwt.encode(
        {
            "sub": "1",
            "role": "admin",
            "iat": datetime.now(UTC) - timedelta(hours=2),
            "exp": datetime.now(UTC) - timedelta(hours=1),
        },
        settings.secret_key,
        algorithm=settings.jwt_algorithm,
    )
    with pytest.raises(ValueError):
        decode_access_token(expired)


def test_jwt_wrong_secret_rejected():
    token = jwt.encode(
        {"sub": "1", "role": "admin"},
        "a-different-secret",
        algorithm=settings.jwt_algorithm,
    )
    with pytest.raises(ValueError):
        decode_access_token(token)


# --- login / me --------------------------------------------------------------


def test_login_success_returns_token_and_me_works(client, db, admin_user):
    token = login(client, "admin@example.com")
    assert token
    resp = client.get("/api/v1/auth/me", headers=auth_headers(token))
    assert resp.status_code == 200
    assert resp.json() == {
        "id": admin_user.id,
        "email": "admin@example.com",
        "username": None,
        "role": "admin",
    }
    # Successful login is audit-logged.
    entry = db.query(AuditLog).filter_by(action="login_success").one()
    assert entry.actor_id == admin_user.id
    assert entry.target == "admin@example.com"


def test_login_wrong_password_401_and_audit_logged(client, db, admin_user):
    resp = client.post(
        "/api/v1/auth/login",
        json={"identifier": "admin@example.com", "password": "WrongPassword1"},
    )
    assert resp.status_code == 401
    entry = db.query(AuditLog).filter_by(action="login_failed").one()
    assert entry.actor_id is None
    assert entry.target == "admin@example.com"


def test_me_with_placeholder_local_email_works(client, db):
    """Regression: a username-seeded admin's placeholder address
    (``admin@neuroshield.local``) must not 500 /me — output schemas
    must not re-validate stored emails with EmailStr."""
    from app.core.security import hash_password
    from app.models.user import Role, User

    user = User(
        email="admin@neuroshield.local",
        username="admin",
        password_hash=hash_password("Password123"),
        role=Role.ADMIN,
    )
    db.add(user)
    db.commit()
    token = login(client, "admin")
    resp = client.get("/api/v1/auth/me", headers=auth_headers(token))
    assert resp.status_code == 200, resp.text
    assert resp.json()["email"] == "admin@neuroshield.local"


def test_login_unknown_email_401(client, db):
    resp = client.post(
        "/api/v1/auth/login",
        json={"identifier": "nobody@example.com", "password": "Whatever123"},
    )
    assert resp.status_code == 401
    assert db.query(AuditLog).filter_by(action="login_failed").count() == 1


def test_login_by_username_works(client, db):
    """Sign-in accepts a username handle as well as an email."""
    from app.core.security import hash_password
    from app.models.user import Role, User

    user = User(
        email="handle@example.com",
        username="@Tahir123",
        password_hash=hash_password("Password123"),
        role=Role.ADMIN,
    )
    db.add(user)
    db.commit()
    token = login(client, "@Tahir123")
    assert token
    resp = client.get("/api/v1/auth/me", headers=auth_headers(token))
    assert resp.status_code == 200
    assert resp.json()["username"] == "@Tahir123"
    assert resp.json()["email"] == "handle@example.com"


def test_login_unknown_username_401(client, db):
    resp = client.post(
        "/api/v1/auth/login",
        json={"identifier": "@nobody", "password": "Whatever123"},
    )
    assert resp.status_code == 401


def test_me_without_token_401(client):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_me_with_bad_token_401(client):
    resp = client.get("/api/v1/auth/me", headers=auth_headers("not-a-token"))
    assert resp.status_code == 401


# --- register + RBAC ---------------------------------------------------------


def test_register_by_admin_creates_trainee_and_audits(client, db, admin_user):
    token = login(client, "admin@example.com")
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "new@example.com", "password": "Password123"},
        headers=auth_headers(token),
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["email"] == "new@example.com"
    assert resp.json()["role"] == "trainee"
    entry = db.query(AuditLog).filter_by(action="user_created").one()
    assert entry.actor_id == admin_user.id
    assert entry.target.startswith("user:")


def test_register_by_admin_can_create_instructor(client, admin_user):
    token = login(client, "admin@example.com")
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "inst@example.com",
            "password": "Password123",
            "role": "instructor",
        },
        headers=auth_headers(token),
    )
    assert resp.status_code == 201
    assert resp.json()["role"] == "instructor"


def test_register_duplicate_email_409(client, admin_user):
    token = login(client, "admin@example.com")
    payload = {"email": "dup@example.com", "password": "Password123"}
    assert (
        client.post(
            "/api/v1/auth/register", json=payload, headers=auth_headers(token)
        ).status_code
        == 201
    )
    resp = client.post(
        "/api/v1/auth/register", json=payload, headers=auth_headers(token)
    )
    assert resp.status_code == 409


def test_register_by_trainee_forbidden(client, trainee_user):
    """RBAC denial: a trainee cannot manage users."""
    token = login(client, "trainee@example.com")
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "x@example.com", "password": "Password123"},
        headers=auth_headers(token),
    )
    assert resp.status_code == 403


def test_register_unauthenticated_401(client):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "x@example.com", "password": "Password123"},
    )
    assert resp.status_code == 401


def test_register_short_password_422(client, admin_user):
    token = login(client, "admin@example.com")
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "short@example.com", "password": "abc"},
        headers=auth_headers(token),
    )
    assert resp.status_code == 422
