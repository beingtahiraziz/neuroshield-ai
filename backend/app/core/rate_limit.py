"""Rate limiting — Phase 5 (auth + attack-control endpoints).

Dependency-free in-memory fixed-window limiter (slowapi is not
installed in this environment, and no extra dependency is warranted for
a training deployment). One counter per (scope, client key) per window;
old timestamps are pruned on every check, so memory stays bounded by
the number of distinct clients seen inside a window.

Limits (per client IP, per minute):
* ``auth_login`` — 30/min. Login is also audit-logged on failure.
* ``attack_control`` — 10/min (sandbox start/stop/reset, scenario runs).

When the limit is hit the dependency raises HTTP 429 with a
``Retry-After`` header; the request never reaches the handler.

Test helper: :func:`reset_all` clears every counter (the backend test
suite calls it between tests so limits never leak across tests).
"""

from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

# scope -> (max requests, window seconds)
RATE_LIMITS: dict[str, tuple[int, int]] = {
    "auth_login": (30, 60),
    "attack_control": (10, 60),
    "reputation_check": (10, 60),
}

# Backwards-compatible string view used by earlier docs/tests.
RATE_LIMIT_STRINGS = {"auth_login": "30/minute", "attack_control": "10/minute"}

_counters: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def _client_key(request: Request) -> str:
    if request.client is not None and request.client.host:
        return request.client.host
    return "unknown"


def check_rate_limit(scope: str, key: str, now: float | None = None) -> None:
    """Raise HTTP 429 if ``key`` exceeded ``scope``'s limit in its window."""
    limit, window = RATE_LIMITS[scope]
    now = time.monotonic() if now is None else now
    bucket = _counters[(scope, key)]
    cutoff = now - window
    while bucket and bucket[0] <= cutoff:
        bucket.popleft()
    if len(bucket) >= limit:
        retry_after = int(bucket[0] + window - now) + 1
        raise HTTPException(
            status_code=429,
            detail=f"rate limit exceeded for {scope}: {limit} requests per "
            f"{window}s — retry after {retry_after}s",
            headers={"Retry-After": str(retry_after)},
        )
    bucket.append(now)


def rate_limit(scope: str):
    """FastAPI dependency factory enforcing ``RATE_LIMITS[scope]``."""

    async def _dependency(request: Request) -> None:
        check_rate_limit(scope, _client_key(request))

    return _dependency


def reset_all() -> None:
    """Clear every rate-limit counter (tests only)."""
    _counters.clear()
