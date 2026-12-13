"""Safety-gate tests — these run in Phase 4 CI and must pass."""
import pytest
from neuroshield_attacks.safety import (
    UnsafeTargetError,
    assert_sandbox_target,
    confirm_operator,
)


def test_sandbox_target_allowed():
    assert str(assert_sandbox_target("172.30.0.10")) == "172.30.0.10"

def test_external_target_refused():
    with pytest.raises(UnsafeTargetError):
        assert_sandbox_target("8.8.8.8")

def test_invalid_target_refused():
    with pytest.raises(UnsafeTargetError):
        assert_sandbox_target("not-an-ip")

def test_operator_confirmation():
    assert confirm_operator("I OWN THIS SANDBOX") is True
    assert confirm_operator("yes") is False
