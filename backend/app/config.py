"""Settings from environment only. No defaults that look like secrets.

Database: DATABASE_URL from the environment wins (PostgreSQL in
production / docker-compose). When DATABASE_URL is unset, the app falls
back to a local SQLite file (``sqlite:///./neuroshield.db``) for local
development and tests only — never rely on SQLite in production.
"""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    secret_key: str = "change-me-in-env"
    # None -> SQLite fallback (see app/db/session.py). Set DATABASE_URL
    # in .env / the deployment environment for PostgreSQL.
    database_url: str | None = None
    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    # CORS allow-list for the browser dashboard (comma-separated origins).
    # Local dev default is the Next.js dev server; a Vercel deployment
    # sets this to its deployment URL, e.g.
    # FRONTEND_URL=https://neuroshield-ai.vercel.app
    frontend_url: str = "http://localhost:3000"
    model_path: str = "ml/models/neuroshield_dnn.keras"

    # JWT
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    # Seed admin (Phase 5). Only used when BOTH are set; never hardcode
    # credentials in code. The seeded account has role "admin".
    admin_email: str | None = None
    admin_password: str | None = None
    # Optional handle for the seeded admin (e.g. "@Tahir123") — sign-in
    # accepts the email OR the username.
    admin_username: str | None = None

    class Config:
        env_file = ".env"


settings = Settings()
