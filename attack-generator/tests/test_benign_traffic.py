"""Benign traffic generator tests — Phase 5 Module B part A.

Network calls are mocked: these tests prove validation, the safety gate
and honest counting, without needing a live sandbox.
"""
import pytest

from neuroshield_attacks import benign_traffic
from neuroshield_attacks.safety import UnsafeTargetError

TARGET = "172.30.0.10"


def test_external_target_refused():
    with pytest.raises(UnsafeTargetError):
        benign_traffic.run("8.8.8.8", intensity=1, duration_s=1)


def test_invalid_target_refused():
    with pytest.raises(UnsafeTargetError):
        benign_traffic.run("not-an-ip", intensity=1, duration_s=1)


def test_intensity_out_of_range():
    with pytest.raises(ValueError, match="intensity"):
        benign_traffic.run(TARGET, intensity=0, duration_s=1)
    with pytest.raises(ValueError, match="intensity"):
        benign_traffic.run(TARGET, intensity=11, duration_s=1)


def test_duration_out_of_range():
    with pytest.raises(ValueError, match="duration_s"):
        benign_traffic.run(TARGET, intensity=1, duration_s=301)


def test_dns_query_packet_is_well_formed():
    pkt = benign_traffic._build_dns_query()
    assert pkt[2:4] == b"\x01\x00"  # standard query, recursion desired
    assert pkt[4:6] == b"\x00\x01"  # QDCOUNT = 1
    assert b"dvwa" in pkt and b"local" in pkt


def test_successful_run_counts_honestly(monkeypatch):
    monkeypatch.setattr(benign_traffic, "_http_get", lambda target: 200)
    monkeypatch.setattr(benign_traffic, "_dns_query", lambda target: True)
    rec = benign_traffic.run(TARGET, intensity=1, duration_s=1)
    assert rec["status"] == "completed"
    assert rec["counts"]["http_attempts"] >= 1
    assert rec["counts"]["http_success"] == rec["counts"]["http_attempts"]
    assert rec["counts"]["http_failed"] == 0
    assert rec["counts"]["dns_sent"] >= 1
    assert rec["counts"]["dns_failed"] == 0


def test_failed_http_counted_as_failed_not_success(monkeypatch):
    monkeypatch.setattr(benign_traffic, "_http_get", lambda target: None)
    monkeypatch.setattr(benign_traffic, "_dns_query", lambda target: False)
    rec = benign_traffic.run(TARGET, intensity=1, duration_s=1)
    assert rec["status"] == "completed"
    assert rec["counts"]["http_success"] == 0
    assert rec["counts"]["http_failed"] == rec["counts"]["http_attempts"] >= 1
    assert rec["counts"]["dns_sent"] == 0
    assert rec["counts"]["dns_failed"] >= 1


def test_http_error_status_counts_as_failed(monkeypatch):
    monkeypatch.setattr(benign_traffic, "_http_get", lambda target: 500)
    monkeypatch.setattr(benign_traffic, "_dns_query", lambda target: True)
    rec = benign_traffic.run(TARGET, intensity=1, duration_s=1)
    assert rec["counts"]["http_success"] == 0
    assert rec["counts"]["http_failed"] >= 1
