"""Auth: JWT login / register / me.

- POST /api/v1/auth/login — any user, returns a bearer access token.
  Failed logins are audit-logged (``login_failed``) without revealing
  whether the email exists.
- POST /api/v1/auth/register — admin only; creates a user (default role
  trainee). The first admin is seeded from ADMIN_EMAIL / ADMIN_PASSWORD
  env vars (see app/db/seed.py), never hardcoded.
- GET /api/v1/auth/me — the authenticated user's profile.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.audit import log_audit
from app.core.rate_limit import rate_limit
from app.core.rbac import require_role
from app.core.security import create_access_token, hash_password, verify_password
from app.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse, UserCreate, UserRead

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
