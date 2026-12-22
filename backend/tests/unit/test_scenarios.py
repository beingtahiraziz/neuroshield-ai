"""Phase 5 integration: scenario library CRUD + runs.

The seeded library is PortScan (available), SYNFlood-demo and
BruteForce-demo (blocked — never generate traffic), Benign-baseline
(available). Runs dispatch through the attack controller behind the
sandbox target gate and the operator confirmation.
"""

import pytest

from app.models.user import Role
from tests.conftest import auth_headers, login, make_user

CONFIRM = "I OWN THIS SANDBOX"


@pytest.fixture()
def admin_headers(client, db):
    user = make_user(db, "scen-admin@example.com", Role.ADMIN)
    return auth_headers(login(client, user.email))


@pytest.fixture()
def instructor_headers(client, db):
    user = make_user(db, "scen-inst@example.com", Role.INSTRUCTOR)
    return auth_headers(login(client, user.email))


@pytest.fixture()
def trainee_headers(client, db):
    user = make_user(db, "scen-trainee@example.com", Role.TRAINEE)
    return auth_headers(login(client, user.email))


def test_list_seeds_library_with_availability(client, admin_headers):
    r = client.get("/api/v1/scenarios", headers=admin_headers)
    assert r.status_code == 200, r.text
    items = r.json()["scenarios"]
    by_type = {s["attack_type"]: s for s in items}
    assert {"PortScan", "SYNFlood", "BruteForce", "Benign"} <= set(by_type)
    assert by_type["PortScan"]["available"] is True
    assert by_type["Benign"]["available"] is True
    assert by_type["SYNFlood"]["available"] is False
    assert by_type["BruteForce"]["available"] is False
    assert (
        "container execution is not connected"
        in by_type["SYNFlood"]["availability_note"].lower()
    )
    # Seeding is idempotent — a second list does not duplicate rows.
    assert len(
        client.get("/api/v1/scenarios", headers=admin_headers).json()["scenarios"]
    ) == len(items)


def test_list_requires_auth(client):
    assert client.get("/api/v1/scenarios").status_code == 401


def test_create_scenario_as_instructor(client, instructor_headers):
    r = client.post(
        "/api/v1/scenarios",
        headers=instructor_headers,
        json={"name": "Custom probe", "attack_type": "PortScan", "intensity": 2},
    )
    assert r.status_code == 201, r.text
    assert r.json()["attack_type"] == "PortScan"
    assert r.json()["available"] is True


def test_create_unknown_attack_type_422(client, admin_headers):
    r = client.post(
        "/api/v1/scenarios",
        headers=admin_headers,
        json={"name": "Nope", "attack_type": "ZeroDay", "intensity": 1},
    )
    assert r.status_code == 422


def test_create_forbidden_for_trainee(client, trainee_headers):
    r = client.post(
        "/api/v1/scenarios",
        headers=trainee_headers,
        json={"name": "Nope", "attack_type": "PortScan", "intensity": 1},
    )
    assert r.status_code == 403


def test_get_and_404(client, admin_headers):
    items = client.get("/api/v1/scenarios", headers=admin_headers).json()["scenarios"]
    first = items[0]
    assert (
        client.get(
            f"/api/v1/scenarios/{first['id']}", headers=admin_headers
        ).status_code
        == 200
    )
    assert (
        client.get("/api/v1/scenarios/99999", headers=admin_headers).status_code == 404
    )


def _seeded_id(client, headers, attack_type):
    items = client.get("/api/v1/scenarios", headers=headers).json()["scenarios"]
    return next(s["id"] for s in items if s["attack_type"] == attack_type)


def test_run_blocked_attack_reports_unavailable_and_generates_nothing(
    client, admin_headers
):
    sid = _seeded_id(client, admin_headers, "SYNFlood")
    r = client.post(
        f"/api/v1/scenarios/{sid}/run",
        headers=admin_headers,
        json={"confirmation": CONFIRM, "duration_seconds": 1},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "failed"  # the run did not (must not) generate traffic
    assert body["available"] is False
    assert body["dispatch"]["status"] == "unavailable"
    assert "no traffic was generated" in body["dispatch"]["error"]
    runs = client.get(f"/api/v1/scenarios/{sid}/runs", headers=admin_headers).json()
    assert runs["count"] == 1
    assert runs["runs"][0]["id"] == body["id"]


def test_run_requires_operator_confirmation(client, admin_headers):
    sid = _seeded_id(client, admin_headers, "PortScan")
    r = client.post(
        f"/api/v1/scenarios/{sid}/run",
        headers=admin_headers,
        json={"duration_seconds": 1},
    )
    assert r.status_code == 403, r.text
    assert "confirmation" in r.json()["detail"]


def test_run_rejects_target_outside_sandbox(client, admin_headers):
    sid = _seeded_id(client, admin_headers, "PortScan")
    r = client.post(
        f"/api/v1/scenarios/{sid}/run",
        headers=admin_headers,
        json={"confirmation": CONFIRM, "target": "8.8.8.8", "duration_seconds": 1},
    )
    assert r.status_code == 422, r.text


def test_run_portscan_without_nmap_fails_honestly(client, admin_headers):
    """Nmap is not installed in this VM: the run fails with a clear error
    instead of pretending a scan happened."""
    sid = _seeded_id(client, admin_headers, "PortScan")
    r = client.post(
        f"/api/v1/scenarios/{sid}/run",
        headers=admin_headers,
        json={"confirmation": CONFIRM, "duration_seconds": 1},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "failed"
    assert "nmap" in (body["dispatch"] or {}).get("error", "").lower()


def test_run_forbidden_for_trainee(client, trainee_headers, admin_headers):
    sid = _seeded_id(client, admin_headers, "PortScan")
    r = client.post(
        f"/api/v1/scenarios/{sid}/run",
        headers=trainee_headers,
        json={"confirmation": CONFIRM, "duration_seconds": 1},
    )
    assert r.status_code == 403


def test_delete_scenario_as_admin(client, admin_headers, instructor_headers):
    r = client.post(
        "/api/v1/scenarios",
        headers=instructor_headers,
        json={"name": "Delete me", "attack_type": "Benign", "intensity": 1},
    )
    sid = r.json()["id"]
    assert (
        client.delete(f"/api/v1/scenarios/{sid}", headers=admin_headers).status_code
        == 204
    )
    assert (
        client.get(f"/api/v1/scenarios/{sid}", headers=admin_headers).status_code == 404
    )
