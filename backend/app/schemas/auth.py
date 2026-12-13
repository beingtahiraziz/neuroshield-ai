"""Auth schemas — Pydantic v2 models (login request / token response)."""

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.user import Role


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    """Admin-only: create a user. Role defaults to trainee."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    role: Role = Role.TRAINEE


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    role: Role
