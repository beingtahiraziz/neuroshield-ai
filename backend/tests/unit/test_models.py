"""Phase 5 model tests: all seven tables, FKs, relationships, indexes."""

from datetime import UTC, datetime

import pytest
from sqlalchemy.exc import IntegrityError

from app.db.base import Base
from app.models.alert import Alert, AlertStatus, Severity
from app.models.audit_log import AuditLog
from app.models.flow import Flow, Verdict
from app.models.model_version import ModelVersion
from app.models.scenario import RunStatus, Scenario, ScenarioRun
from app.models.user import Role, User
from tests.conftest import make_user


def test_user_unique_email(db):
    make_user(db, "dup@example.com", Role.TRAINEE)
    with pytest.raises(IntegrityError):
        make_user(db, "dup@example.com", Role.INSTRUCTOR)


def test_user_role_default_is_trainee(db):
    user = User(email="plain@example.com", password_hash="hash")
    db.add(user)
    db.commit()
    assert user.role == Role.TRAINEE
    assert user.created_at is not None
    assert user.updated_at is not None


def test_all_tables_exist():
    expected = {
        "users",
        "flows",
        "alerts",
        "scenarios",
        "scenario_runs",
        "model_versions",
        "audit_logs",
    }
    assert expected.issubset(set(Base.metadata.tables))


def test_required_indexes_present():
    flows = Base.metadata.tables["flows"]
    alerts = Base.metadata.tables["alerts"]
    flow_indexes = {idx.name for idx in flows.indexes}
    alert_indexes = {idx.name for idx in alerts.indexes}
    assert "ix_flows_captured_at" in flow_indexes
    assert "ix_flows_predicted_class" in flow_indexes
    assert "ix_alerts_status" in alert_indexes


def test_flow_alert_relationship_and_cascade(db):
    version = ModelVersion(version="v0.1-test", metrics={}, file_hash="abc")
    db.add(version)
    db.commit()
    flow = Flow(
        captured_at=datetime.now(UTC),
        src_ip="172.30.0.10",
        dst_ip="172.30.0.20",
        dst_port=80,
        predicted_class="PortScan",
        confidence=0.91,
        verdict=Verdict.ATTACK,
        model_version_id=version.id,
        raw_features={"flow_duration": 123},
    )
    db.add(flow)
    db.commit()
    alert = Alert(flow_id=flow.id, severity=Severity.HIGH)
    db.add(alert)
    db.commit()
    assert alert.flow is flow
    assert flow.alerts == [alert]
    assert alert.status == AlertStatus.NEW
    assert flow.model_version is version
    assert version.flows == [flow]
    # Deleting the flow cascades to its alerts.
    db.delete(flow)
    db.commit()
    assert db.query(Alert).count() == 0


def test_scenario_run_lifecycle(db):
    instructor = make_user(db, "inst@example.com", Role.INSTRUCTOR)
    scenario = Scenario(
        name="SYN flood",
        attack_type="syn_flood",
        intensity=3,
        created_by=instructor.id,
    )
    db.add(scenario)
    db.commit()
    run = ScenarioRun(
        scenario_id=scenario.id,
        started_by=instructor.id,
        started_at=datetime.now(UTC),
        status=RunStatus.RUNNING,
    )
    db.add(run)
    db.commit()
    assert run.scenario is scenario
    assert scenario.runs == [run]
    assert scenario.created_by_user is instructor
    run.status = RunStatus.COMPLETED
    run.ended_at = datetime.now(UTC)
    db.commit()
    assert db.get(ScenarioRun, run.id).status == RunStatus.COMPLETED


def test_audit_log_append_only_fields(db):
    admin = make_user(db, "admin@example.com", Role.ADMIN)
    entry = AuditLog(
        actor_id=admin.id, action="login_success", target="admin@example.com"
    )
    db.add(entry)
    db.commit()
    assert entry.id is not None
    assert entry.created_at is not None
    assert entry.actor is admin
    assert admin.audit_entries == [entry]
    # AuditLog has no updated_at — rows are never updated.
    assert "updated_at" not in AuditLog.__table__.columns


def test_model_version_unique_version(db):
    db.add(ModelVersion(version="v1", metrics={"detection_rate": 0.97}))
    db.commit()
    with pytest.raises(IntegrityError):
        db.add(ModelVersion(version="v1"))
        db.commit()
