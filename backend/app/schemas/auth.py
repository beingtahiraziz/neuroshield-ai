"""Auth schemas — Pydantic v2 models (login request / token response)."""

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
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    username: str | None = None
    role: Role
