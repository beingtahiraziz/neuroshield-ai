"""Controller dispatch tests — Phase 5 Module B part A."""

import pytest
from neuroshield_attacks import controller
from neuroshield_attacks.safety import UnsafeTargetError

TARGET = "172.30.0.10"
CONFIRM = "I OWN THIS SANDBOX"


def _stub_run(**kwargs):
    return {"run_id": "stub", "attack": "stub", "status": "completed", "kwargs": kwargs}


def test_dispatch_port_scan(monkeypatch):
    monkeypatch.setattr("neuroshield_attacks.port_scan.run", _stub_run)
    rec = controller.run_attack("port_scan", TARGET, CONFIRM, intensity=2, duration_s=5)
    assert rec["status"] == "completed"
    assert rec["kwargs"]["target"] == TARGET
    assert rec["kwargs"]["intensity"] == 2
    assert rec["kwargs"]["duration_s"] == 5


def test_dispatch_benign_traffic(monkeypatch):
    monkeypatch.setattr("neuroshield_attacks.benign_traffic.run", _stub_run)
    rec = controller.run_attack(
        "benign_traffic", TARGET, CONFIRM, intensity=1, duration_s=1
    )
    assert rec["status"] == "completed"


def test_dispatch_replay_requires_pcap_path():
    with pytest.raises(ValueError, match="pcap_path"):
        controller.run_attack("replay", TARGET, CONFIRM)


def test_dispatch_replay(monkeypatch):
    monkeypatch.setattr("neuroshield_attacks.replay.run", _stub_run)
    rec = controller.run_attack("replay", TARGET, CONFIRM, pcap_path="/tmp/x.pcap")
    assert rec["status"] == "completed"
    assert rec["kwargs"]["pcap_path"] == "/tmp/x.pcap"


@pytest.mark.parametrize("attack", ["syn_flood", "brute_force", "packet_injection"])
def test_sandbox_generators_dispatch(monkeypatch, attack):
    monkeypatch.setattr(f"neuroshield_attacks.{attack}.run", _stub_run)
    rec = controller.run_attack(attack, TARGET, CONFIRM, intensity=1, duration_s=1)
    assert rec["status"] == "completed"
    assert rec["kwargs"]["target"] == TARGET


def test_unknown_attack_rejected():
    with pytest.raises(ValueError, match="unknown attack"):
        controller.run_attack("nuke", TARGET, CONFIRM)


def test_external_target_refused():
    with pytest.raises(UnsafeTargetError):
        controller.run_attack("port_scan", "8.8.8.8", CONFIRM)


def test_wrong_confirmation_refused():
    with pytest.raises(PermissionError, match="confirmation required"):
        controller.run_attack("port_scan", TARGET, "yes")


def test_intensity_out_of_range():
    with pytest.raises(ValueError, match="intensity"):
        controller.run_attack("port_scan", TARGET, CONFIRM, intensity=11)
    with pytest.raises(ValueError, match="intensity"):
        controller.run_attack("port_scan", TARGET, CONFIRM, intensity=0)


def test_duration_out_of_range():
    with pytest.raises(ValueError, match="duration_s"):
        controller.run_attack("port_scan", TARGET, CONFIRM, duration_s=301)
    with pytest.raises(ValueError, match="duration_s"):
        controller.run_attack("port_scan", TARGET, CONFIRM, duration_s=0)
