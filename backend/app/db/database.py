from collections.abc import Generator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Base declarative class for SQLAlchemy models."""


def ensure_sqlite_directory(database_url: str) -> None:
    """Create parent directory for file-backed SQLite databases if missing."""
    url = make_url(database_url)
    if url.drivername.startswith("sqlite") and url.database and url.database != ":memory:":
        Path(url.database).parent.mkdir(parents=True, exist_ok=True)


def build_engine(database_url: str) -> Engine:
    """Create a SQLAlchemy engine configured for SQLite or other backends."""
    ensure_sqlite_directory(database_url)
    is_sqlite = database_url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    created_engine = create_engine(
        database_url,
        connect_args=connect_args,
        pool_pre_ping=True,
    )

    if is_sqlite:
        @event.listens_for(created_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return created_engine


_settings = get_settings()
engine = build_engine(_settings.effective_database_url)
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    expire_on_commit=False,
)


def _ensure_sqlite_columns(bind_engine: Engine) -> None:
    """Safely add Milestone 3 JSON columns if upgrading an existing SQLite DB."""
    if not str(bind_engine.url).startswith("sqlite"):
        return

    required_json_columns = ("classification", "ai_plan", "ai_metadata")
    with bind_engine.begin() as conn:
        rows = conn.execute(text("PRAGMA table_info(meal_sessions)")).fetchall()
        existing = {row[1] for row in rows}
        for col_name in required_json_columns:
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE meal_sessions ADD COLUMN {col_name} JSON"))


def init_db(target_engine: Engine | None = None) -> None:
    """Initialize database tables on application startup."""
    from app.db import models  # noqa: F401 - register ORM models before create_all

    bind_engine = target_engine or engine
    ensure_sqlite_directory(str(bind_engine.url))
    Base.metadata.create_all(bind=bind_engine)
    _ensure_sqlite_columns(bind_engine)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped SQLAlchemy database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
