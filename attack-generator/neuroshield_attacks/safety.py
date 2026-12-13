"""Safety gate: attacks may only target the isolated sandbox.

This is implemented in Phase 4 because it is a safety control, not a feature.
"""
import ipaddress

from .config import SANDBOX_NETWORK


class UnsafeTargetError(ValueError):
    """Raised when a target is outside the sandbox."""

def assert_sandbox_target(target: str) -> ipaddress.IPv4Address:
    """Return the target address if it is inside the sandbox, else raise."""
    try:
        addr = ipaddress.ip_address(target)
    except ValueError as exc:
        raise UnsafeTargetError(f"not a valid IP address: {target!r}") from exc
    if addr not in SANDBOX_NETWORK:
        raise UnsafeTargetError(
            f"refusing to attack {target}: outside sandbox {SANDBOX_NETWORK}"
        )
    return addr  # type: ignore[return-value]

def confirm_operator(confirmation: str) -> bool:
    """Operator must explicitly confirm they own the target. Case-sensitive."""
    return confirmation == "I OWN THIS SANDBOX"
