"""Seed the initial admin account from environment variables only.

Creates the admin user (role ``admin``) when BOTH ``ADMIN_EMAIL`` and
``ADMIN_PASSWORD`` are set and no user with that email exists yet.
No credentials are ever hardcoded here — without the env vars, nothing
is seeded and registration stays admin-only via an existing admin.

Run once at startup (see app/main.py lifespan) or manually::

    ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='...' python -m app.db.seed
"""

from sqlalchemy.orm import Session

from app.config import settings
from app.core.audit import log_audit
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import Role, User


def seed_admin(db: Session) -> User | None:
    """Create the admin user if env vars are set and it does not exist."""
    if not settings.admin_email or not settings.admin_password:
        return None
    existing = db.query(User).filter(User.email == settings.admin_email).first()
    if existing is not None:
        return existing
    admin = User(
        email=settings.admin_email,
        password_hash=hash_password(settings.admin_password),
        role=Role.ADMIN,
    )
    db.add(admin)
    db.flush()
    log_audit(db, action="admin_seeded", actor_id=admin.id, target=admin.email)
    db.commit()
    db.refresh(admin)
    return admin


def main() -> None:  # pragma: no cover - manual CLI entry point
    with SessionLocal() as db:
        admin = seed_admin(db)
        if admin is None:
            print("ADMIN_EMAIL / ADMIN_PASSWORD not set — nothing seeded.")
        else:
            print(f"Admin user ready: {admin.email} (id={admin.id})")


if __name__ == "__main__":
    main()
