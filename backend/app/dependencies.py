"""Shared FastAPI dependencies: DB session and the authenticated user."""

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.session import get_session
from app.models.user import User

# Swagger "Authorize" button posts the bearer token to /api/v1/auth/login.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

# Re-exported so routers can write ``Depends(get_db)``.
get_db = get_session

# Module-level dependency singletons. B008 forbids Depends() calls in
# parameter defaults; these are the exact objects FastAPI expects,
# created once at import and reused as defaults below.
_Token = Depends(oauth2_scheme)
_Db = Depends(get_db)


def get_current_user(token: str = _Token, db: Session = _Db) -> User:
    """Validate the bearer JWT and load the user it belongs to."""
    credentials_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
    except ValueError:
        raise credentials_exc from None
    if user_id is None:
        raise credentials_exc
    user = db.get(User, int(user_id))
    if user is None:
        raise credentials_exc
    return user
