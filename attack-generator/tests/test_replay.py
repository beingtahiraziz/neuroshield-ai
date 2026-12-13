"""tcpreplay wrapper tests — Phase 5 Module B part A.

tcpreplay is not installed in this VM, so the success path is exercised
with a mocked subprocess; the missing-binary and missing-file paths are
exercised for real (they must fail gracefully, never fake a replay).
"""
import subprocess

import pytest

from neuroshield_attacks import replay
from neuroshield_attacks.safety import UnsafeTargetError

TARGET = "172.30.0.10"


def test_external_target_refused(tmp_path):
    pcap = tmp_path / "x.pcap"
    pcap.write_bytes(b"fake")
    with pytest.raises(UnsafeTargetError):
        replay.run(pcap, "8.8.8.8")


def test_missing_pcap_file_fails_gracefully(tmp_path):
    rec = replay.run(tmp_path / "nope.pcap", TARGET)
    assert rec["status"] == "failed"
    assert "not found" in rec["error"]


def test_missing_tcpreplay_fails_gracefully(monkeypatch, tmp_path):
    pcap = tmp_path / "x.pcap"
    pcap.write_bytes(b"fake")
    monkeypatch.setattr("neuroshield_attacks.replay.shutil.which", lambda _: None)
    rec = replay.run(pcap, TARGET)
    assert rec["status"] == "failed"
    assert "tcpreplay is not installed" in rec["error"]


def test_success_parses_packet_count(monkeypatch, tmp_path):
    pcap = tmp_path / "x.pcap"
    pcap.write_bytes(b"fake")

    def fake_run(cmd, **kwargs):
        assert cmd[0] == "tcpreplay"
        assert "-M" in cmd and "1" in cmd
        assert cmd[-1] == str(pcap)
        return subprocess.CompletedProcess(
            cmd, 0, stdout="Actual: 42 packets (1234 bytes) sent\n", stderr=""
        )

    monkeypatch.setattr("neuroshield_attacks.replay.shutil.which", lambda _: "/usr/bin/tcpreplay")
    monkeypatch.setattr("neuroshield_attacks.replay.subprocess.run", fake_run)
    rec = replay.run(pcap, TARGET, intensity=1, duration_s=5)
    assert rec["status"] == "completed"
    assert rec["counts"]["packets_replayed"] == 42


def test_nonzero_exit_fails_gracefully(monkeypatch, tmp_path):
    pcap = tmp_path / "x.pcap"
    pcap.write_bytes(b"fake")
    monkeypatch.setattr("neuroshield_attacks.replay.shutil.which", lambda _: "/usr/bin/tcpreplay")
    monkeypatch.setattr(
        "neuroshield_attacks.replay.subprocess.run",
        lambda cmd, **kwargs: subprocess.CompletedProcess(
            cmd, 1, stdout="", stderr="tcpreplay: can't open file\n"
        ),
    )
    rec = replay.run(pcap, TARGET)
    assert rec["status"] == "failed"
    assert "exited with code 1" in rec["error"]
