"""Tests for GET /api/v1/auth/users and DELETE /api/v1/auth/users/{id}.

Admin only; list is paginated (limit/offset, total count); delete
refuses self-delete (403, while other admins exist) and deleting the
last remaining admin (409). Tests create their own users with their
own passwords — no credentials are hardcoded anywhere.
"""

from app.models.user import Role, User
from tests.conftest import auth_headers, login, make_user


def _token(client, email: str) -> str:
    return login(client, email)


def test_list_users_admin(client, db, admin_user, trainee_user):
    r = client.get(
        "/api/v1/auth/users", headers=auth_headers(_token(client, "admin@example.com"))
    )
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 2
    assert body["count"] == 2
    assert {u["email"] for u in body["users"]} == {
        "admin@example.com",
        "trainee@example.com",
    }
    row = next(u for u in body["users"] if u["email"] == "admin@example.com")
    assert row["id"] == admin_user.id
    assert row["role"] == "admin"
    assert row["username"] is None
    assert row["created_at"]
    assert "password_hash" not in row
    # The dashboard-style aliases mirror GET /flows.
    assert body["items"] == body["users"]
    assert body["limit"] == 100
    assert body["offset"] == 0


def test_list_users_pagination(client, db, admin_user):
    for i in range(3):
        make_user(db, f"user{i}@example.com", Role.TRAINEE)
    headers = auth_headers(_token(client, "admin@example.com"))
    page1 = client.get("/api/v1/auth/users?limit=2&offset=0", headers=headers).json()
    assert page1["total"] == 4
    assert page1["count"] == 2
    assert len(page1["users"]) == 2
    page2 = client.get("/api/v1/auth/users?limit=2&offset=2", headers=headers).json()
    assert page2["count"] == 2
    assert {u["email"] for u in page1["users"]} & {
        u["email"] for u in page2["users"]
    } == set()
    page3 = client.get("/api/v1/auth/users?limit=2&offset=4", headers=headers).json()
    assert page3["count"] == 0
    assert page3["total"] == 4


def test_list_users_non_admin_forbidden(client, db, admin_user, trainee_user):
    r = client.get(
        "/api/v1/auth/users",
        headers=auth_headers(_token(client, "trainee@example.com")),
    )
    assert r.status_code == 403


def test_list_users_unauthenticated(client, admin_user):
    assert client.get("/api/v1/auth/users").status_code == 401


def test_delete_user_success(client, db, admin_user, trainee_user):
    headers = auth_headers(_token(client, "admin@example.com"))
    r = client.delete(f"/api/v1/auth/users/{trainee_user.id}", headers=headers)
    assert r.status_code == 200
    assert r.json()["deleted"] is True
    assert r.json()["id"] == trainee_user.id
    assert db.get(User, trainee_user.id) is None
    assert client.get("/api/v1/auth/users", headers=headers).json()["total"] == 1
    # The deleted user can no longer log in.
    bad = client.post(
        "/api/v1/auth/login",
        json={"identifier": "trainee@example.com", "password": "Password123"},
    )
    assert bad.status_code == 401


def test_delete_user_not_found(client, admin_user):
    r = client.delete(
        "/api/v1/auth/users/99999",
        headers=auth_headers(_token(client, "admin@example.com")),
    )
    assert r.status_code == 404


def test_delete_self_forbidden_when_other_admins_exist(client, db, admin_user):
    make_user(db, "admin2@example.com", Role.ADMIN)
    r = client.delete(
        f"/api/v1/auth/users/{admin_user.id}",
        headers=auth_headers(_token(client, "admin@example.com")),
    )
    assert r.status_code == 403
    assert db.get(User, admin_user.id) is not None


def test_delete_last_admin_conflict(client, admin_user):
    """The sole admin cannot be deleted — the system must keep one admin."""
    r = client.delete(
        f"/api/v1/auth/users/{admin_user.id}",
        headers=auth_headers(_token(client, "admin@example.com")),
    )
    assert r.status_code == 409
    assert "last remaining admin" in r.json()["detail"]


def test_delete_non_last_admin_succeeds(client, db, admin_user):
    second = make_user(db, "admin2@example.com", Role.ADMIN)
    headers = auth_headers(_token(client, "admin@example.com"))
    r = client.delete(f"/api/v1/auth/users/{second.id}", headers=headers)
    assert r.status_code == 200
    assert client.get("/api/v1/auth/users", headers=headers).json()["total"] == 1


def test_delete_user_non_admin_forbidden(client, db, admin_user, trainee_user):
    r = client.delete(
        f"/api/v1/auth/users/{admin_user.id}",
        headers=auth_headers(_token(client, "trainee@example.com")),
    )
    assert r.status_code == 403
    assert db.get(User, admin_user.id) is not None
