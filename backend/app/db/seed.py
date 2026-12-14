"""Seed the initial admin account from environment variables only.

Creates the admin user (role ``admin``) when ``ADMIN_PASSWORD`` is set.
``ADMIN_EMAIL`` names the account; when it is unset but ``ADMIN_USERNAME``
is set, the email defaults to ``<username>@neuroshield.local`` — a local
placeholder that is never used for mail (this project sends no email).
No credentials are ever hardcoded here — without the env vars, nothing
is seeded and registration stays admin-only via an existing admin.

The seed is an upsert, not create-only: if the admin already exists and
the env vars now carry a different username or password, the stored
account is updated. That is how the admin password is changed later —
edit the env vars on the host and restart/redeploy.

Run once at startup (see app/main.py lifespan) or manually::

    ADMIN_USERNAME='@Tahir123' ADMIN_PASSWORD='...' python -m app.db.seed
"""

from sqlalchemy.orm import Session

from app.config import settings
from app.core.audit import log_audit
from app.core.security import hash_password, verify_password
from app.db.session import SessionLocal
from app.models.user import Role, User


def _normalise_username(username: str | None) -> str | None:
    """Strip whitespace; keep the handle exactly as given otherwise."""
    if username is None:
        return None
    username = username.strip()
    return username or None


def seed_admin(db: Session) -> User | None:
    """Create the admin user, or update it when the env vars changed."""
    if not settings.admin_password:
        return None
    username = _normalise_username(settings.admin_username)
    email = (settings.admin_email or "").strip() or None
    if email is None and username is not None:
        email = f"{username.lstrip('@').lower()}@neuroshield.local"
    if email is None:
        return None

    existing = db.query(User).filter(User.email == email).first()
    if existing is None and username is not None:
        existing = db.query(User).filter(User.username == username).first()
    if existing is not None:
        changed = False
        if username is not None and existing.username != username:
            # Never steal a handle another account already owns.
            clash = (
                db.query(User)
                .filter(User.username == username, User.id != existing.id)
                .first()
            )
            if clash is None:
                existing.username = username
                changed = True
        if not verify_password(settings.admin_password, existing.password_hash):
            existing.password_hash = hash_password(settings.admin_password)
            changed = True
        if changed:
            log_audit(db, action="admin_updated", actor_id=existing.id, target=email)
            db.commit()
            db.refresh(existing)
        return existing

    admin = User(
        email=email,
        username=username,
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
            print("ADMIN_PASSWORD not set — nothing seeded.")
        else:
            print(f"Admin user ready: {admin.email} (id={admin.id})")


if __name__ == "__main__":
    main()
