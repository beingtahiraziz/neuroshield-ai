"""Auth: JWT login / register / me.

- POST /api/v1/auth/login — any user, returns a bearer access token.
  Failed logins are audit-logged (``login_failed``) without revealing
  whether the email exists.
- POST /api/v1/auth/register — admin only; creates a user (default role
  trainee). The first admin is seeded from ADMIN_EMAIL / ADMIN_PASSWORD
  env vars (see app/db/seed.py), never hardcoded.
- GET /api/v1/auth/users — admin only; paginated user list.
- DELETE /api/v1/auth/users/{id} — admin only; refuses self-delete (403)
  and deleting the last remaining admin (409).
- GET /api/v1/auth/me — the authenticated user's profile.
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.rate_limit import rate_limit
from app.core.rbac import require_role
from app.core.security import create_access_token, hash_password, verify_password
from app.dependencies import get_current_user, get_db
from app.models.user import Role, User
from app.schemas.auth import (
    LoginRequest,
    TokenResponse,
    UserCreate,
    UserListRead,
    UserRead,
)

router = APIRouter(prefix="/auth", tags=["auth"])

# Module-level dependency singletons (B008: Depends() / require_role()
# calls must not sit in parameter defaults).
_Db = Depends(get_db)
_RequireAdmin = Depends(require_role("admin"))
_CurrentUser = Depends(get_current_user)


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit("auth_login"))],
)
def login(payload: LoginRequest, db: Session = _Db) -> TokenResponse:
    """Authenticate with email or username + password; return a JWT token."""
    user = (
        db.query(User)
        .filter(
            or_(
                User.email == payload.identifier,
                User.username == payload.identifier,
            )
        )
        .first()
    )
    if user is None or not verify_password(payload.password, user.password_hash):
        # Same response either way: do not leak whether the identifier exists.
        log_audit(db, action="login_failed", actor_id=None, target=payload.identifier)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email/username or password",
        )
    log_audit(db, action="login_success", actor_id=user.id, target=user.email)
    db.commit()
    return TokenResponse(
        access_token=create_access_token(subject=str(user.id), role=user.role.value)
    )


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register(
    payload: UserCreate,
    db: Session = _Db,
    admin: User = _RequireAdmin,
) -> User:
    """Create a user. Admin only — trainees/instructors get 403."""
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        )
    if payload.username is not None:
        clash = db.query(User).filter(User.username == payload.username).first()
        if clash is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A user with this username already exists",
            )
    user = User(
        email=payload.email,
        username=payload.username,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.flush()
    log_audit(db, action="user_created", actor_id=admin.id, target=f"user:{user.id}")
    db.commit()
    db.refresh(user)
    return user


@router.get("/me", response_model=UserRead)
def me(user: User = _CurrentUser) -> User:
    """Return the authenticated user's profile."""
    return user


@router.get("/users")
def list_users(
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = _Db,
    admin: User = _RequireAdmin,
) -> dict:
    """List users (admin only), paginated. The envelope carries both
    ``users``/``count`` (backend convention) and ``items``/``total``
    (what the dashboard client accepts), like GET /flows."""
    total = db.query(User).count()
    users = db.query(User).order_by(User.id).offset(offset).limit(limit).all()
    items = [UserListRead.model_validate(u) for u in users]
    return {
        "users": items,
        "items": items,
        "count": len(items),
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = _Db,
    admin: User = _RequireAdmin,
) -> dict:
    """Delete a user (admin only).

    Guards: deleting the last remaining admin is 409 (the system must
    always keep one admin — checked first, so a sole admin deleting
    themselves gets 409, not 403); deleting your own account while
    other admins exist is 403; an unknown id is 404.
    """
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"user {user_id} not found",
        )
    if target.role == Role.ADMIN:
        remaining_admins = db.query(User).filter(User.role == Role.ADMIN).count()
        if remaining_admins <= 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="cannot delete the last remaining admin",
            )
    if target.id == admin.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="cannot delete your own account",
        )
    db.delete(target)
    log_audit(db, action="user_deleted", actor_id=admin.id, target=f"user:{target.id}")
    db.commit()
    return {"deleted": True, "id": target.id, "email": target.email}
