"""Auth schemas — Pydantic v2 models (login request / token response)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.user import Role


class LoginRequest(BaseModel):
    """Sign in with an email OR a username handle (e.g. "@Tahir123")."""

    identifier: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    """Admin-only: create a user. Role defaults to trainee."""

    email: EmailStr
    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=64,
        pattern=r"^@?[A-Za-z0-9_.\-]+$",
    )
    password: str = Field(min_length=8, max_length=72)
    role: Role = Role.TRAINEE


class UserRead(BaseModel):
    """Output model — ``email`` is plain ``str`` on purpose: a stored
    address can be the seed placeholder ``<username>@neuroshield.local``,
    which email-validator rejects as a reserved name, so re-validating
    it here would 500 every /me call for a username-seeded admin.
    Input validation stays on :class:`UserCreate` (EmailStr)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    username: str | None = None
    role: Role


class UserListRead(BaseModel):
    """One row of the admin user list (GET /auth/users). Same fields as
    :class:`UserRead` plus ``created_at``."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str  # plain str, same reason as UserRead (seed placeholder)
    username: str | None = None
    role: Role
    created_at: datetime
