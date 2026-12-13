"""Auth helpers — bcrypt password hashing + JWT issue/verify (python-jose).

Password hashing uses the ``bcrypt`` library directly, not passlib:
passlib 1.7.4 is incompatible with bcrypt >= 4.1 (it reads the removed
``bcrypt.__about__`` attribute and raises). ``bcrypt`` itself is already
in requirements.txt.

No password or token logic is faked here.
"""

from datetime import UTC, datetime, timedelta

from jose import JWTError, jwt

from app.config import settings

# bcrypt truncates passwords at 72 bytes; reject longer ones explicitly
# instead of silently hashing a prefix.
_MAX_PASSWORD_BYTES = 72


def hash_password(password: str) -> str:
    """Return a bcrypt hash of ``password`` (never store plaintext)."""
    import bcrypt

    raw = password.encode("utf-8")
    if len(raw) > _MAX_PASSWORD_BYTES:
        raise ValueError("password must be at most 72 bytes")
    return bcrypt.hashpw(raw, bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Check ``password`` against a bcrypt hash; False on any mismatch."""
    import bcrypt

    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(subject: str, role: str) -> str:
    """Issue a signed JWT. ``sub`` is the user id, ``role`` the RBAC role."""
    now = datetime.now(UTC)
    payload = {
        "sub": str(subject),
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Verify a JWT and return its claims; raises ValueError if invalid."""
    try:
        return jwt.decode(
            token, settings.secret_key, algorithms=[settings.jwt_algorithm]
        )
    except JWTError as exc:
        raise ValueError("invalid or expired token") from exc
