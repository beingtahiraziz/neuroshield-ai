"""Role-based access control. Roles: admin, instructor, trainee.

Usage in any router::

    from app.core.rbac import require_role
    from app.dependencies import get_current_user

    @router.post("/scenarios", dependencies=[Depends(require_role("admin", "instructor"))])
    ...

or, when the handler needs the user object::

    @router.delete("/users/{user_id}")
    def delete_user(user: User = Depends(require_role("admin"))): ...

Role rules (Phase 5):
- admin: everything, including user management and model versions.
- instructor: manage scenarios and runs, triage alerts; no user or
  model-version management.
- trainee: read-only participation; cannot manage users, scenarios,
  or model versions.
"""

from fastapi import Depends, HTTPException, status

from app.dependencies import get_current_user
from app.models.user import Role, User

ROLES = ("admin", "instructor", "trainee")

# Module-level singleton for the current-user dependency (B008:
# Depends() calls must not sit in parameter defaults).
_CurrentUser = Depends(get_current_user)

# Convenience sets for the common gates.
ADMIN_ONLY = ("admin",)
STAFF = ("admin", "instructor")  # can manage scenarios / runs / alerts
ANY_ROLE = ("admin", "instructor", "trainee")


def require_role(*roles: str):
    """Dependency factory: allow only users whose role is in ``roles``.

    Returns the authenticated :class:`User` so handlers can use it.
    Raises 403 when the role is not allowed, 401 when unauthenticated
    (via ``get_current_user``).
    """
    allowed = {Role(r) for r in roles}

    def _check(user: User = _CurrentUser) -> User:
        if user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"role '{user.role.value}' is not allowed here; "
                f"requires one of: {', '.join(sorted(r.value for r in allowed))}",
            )
        return user

    return _check
