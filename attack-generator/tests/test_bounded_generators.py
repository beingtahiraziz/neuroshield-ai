"""Check hard limits and target gates without sending network traffic."""

from types import SimpleNamespace

import pytest
from neuroshield_attacks import brute_force, packet_injection, syn_flood
from neuroshield_attacks.safety import UnsafeTargetError


@pytest.mark.parametrize("module", [syn_flood, brute_force, packet_injection])
def test_external_target_never_reaches_generator(module):
    with pytest.raises(UnsafeTargetError):
        module.run("8.8.8.8", intensity=10, duration_s=300)


def test_syn_count_is_bounded(monkeypatch):
    seen = []
    monkeypatch.setattr(
        syn_flood.subprocess,
        "run",
        lambda command, **kwargs: (
            seen.append(command) or SimpleNamespace(returncode=0, stderr="")
        ),
    )
    record = syn_flood.run("172.30.0.10", intensity=10, duration_s=300)
    assert record["status"] == "completed"
    assert record["counts"]["syn_attempts_requested"] == 200
    assert seen[0][seen[0].index("-c") + 1] == "200"


def test_packet_count_is_bounded(monkeypatch):
    sent = []

    class Layer:
        def __truediv__(self, other):
            return self

    fake = SimpleNamespace(
        IP=lambda **kwargs: Layer(),
        TCP=lambda **kwargs: Layer(),
        Raw=lambda **kwargs: Layer(),
        send=lambda packet, **kwargs: sent.append(kwargs),
    )
    monkeypatch.setattr(packet_injection, "require_scapy", lambda: fake)
    record = packet_injection.run("172.30.0.10", intensity=10, duration_s=300)
    assert record["status"] == "completed"
    assert record["counts"]["packets_sent"] == 50
    assert sent[0]["count"] == 50


def test_brute_force_only_allows_fixed_ssh_service():
    with pytest.raises(ValueError, match="SSH training target"):
        brute_force.run("172.30.0.10")
