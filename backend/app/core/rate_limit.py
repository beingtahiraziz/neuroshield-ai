"""Rate limiting — Phase 5 (auth + attack-control endpoints).

Phase 4 documents the intent only; no limiter is silently disabled.
"""
RATE_LIMITS = {"auth_login": "5/minute", "attack_control": "10/minute"}
