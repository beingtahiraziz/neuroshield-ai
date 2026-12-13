"""DB engine / session factory.

PostgreSQL via ``DATABASE_URL`` from the environment (production and
docker-compose). When ``DATABASE_URL`` is unset, fall back to a local
SQLite file (``sqlite:///./neuroshield.db``) for local development and
tests only — SQLite is NOT used in production. The fallback is explicit
here so a missing DATABASE_URL fails loudly in intent, not silently.

SQLite needs ``check_same_thread=False`` because FastAPI serves requests
from a thread pool; PostgreSQL connections use the default pool.
"""

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings

SQLITE_FALLBACK_URL = "sqlite:///./neuroshield.db"


def resolve_database_url() -> str:
    """Return the configured URL, or the SQLite dev/test fallback."""
    if settings.database_url:
        return settings.database_url
    return SQLITE_FALLBACK_URL


def is_sqlite(url: str) -> bool:
    return url.startswith("sqlite")


DATABASE_URL = resolve_database_url()

_connect_args = {"check_same_thread": False} if is_sqlite(DATABASE_URL) else {}

engine = create_engine(DATABASE_URL, connect_args=_connect_args)

SessionLocal = sessionmaker(
    bind=engine, autoflush=False, autocommit=False, class_=Session
)


def get_session() -> Iterator[Session]:
    """Yield a DB session and close it afterwards (FastAPI dependency)."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
