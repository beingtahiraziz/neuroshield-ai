"""Bounded, unsuccessful SSH login attempts in the isolated sandbox."""

from ._util import finish_record, new_run_record, start_record, validate_run_params
from .safety import assert_sandbox_target


def run(
    target: str,
    intensity: int = 1,
    duration_s: int | None = None,
    port: int = 2222,
    username: str = "trainee",
) -> dict:
    assert_sandbox_target(target)
    duration = validate_run_params(intensity, duration_s)
    if target != "172.30.0.11":
        raise ValueError("SSH training target must be 172.30.0.11")
    if port != 2222 or username != "trainee":
        raise ValueError("SSH training service is trainee@172.30.0.11:2222")
    record = new_run_record("brute_force", target, intensity, duration)
    start_record(record)
    try:
        import paramiko
    except ImportError:
        return finish_record(
            record, "failed", "paramiko is required in the attacker container"
        )
    attempted = 0
    for index in range(min(20, intensity * duration)):
        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        try:
            client.connect(
                target,
                port=port,
                username=username,
                password=f"neuroshield-invalid-{index}",
                timeout=2,
                auth_timeout=2,
                banner_timeout=2,
                look_for_keys=False,
                allow_agent=False,
            )
        except paramiko.AuthenticationException:
            attempted += 1
        except (OSError, paramiko.SSHException) as exc:
            record["counts"] = {"login_attempts": attempted}
            return finish_record(record, "failed", str(exc))
        else:
            return finish_record(record, "failed", "unexpected login success; stopped")
        finally:
            client.close()
    record["counts"] = {"login_attempts": attempted}
    record["details"] = {"port": port, "username": username}
    return finish_record(record)
