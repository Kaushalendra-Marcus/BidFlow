"""Database setup.

Uses Postgres when DATABASE_URL is set (production),
falls back to local sqlite for easy review / demo.
"""

import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./bidflow.db")

# Normalise provider URLs and pin the driver explicitly: SQLAlchemy 2.1 defaults
# bare `postgresql://` to psycopg3, while 2.0 defaults to psycopg2. We ship
# psycopg2-binary, so make the choice deterministic across versions.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg2://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)

is_sqlite = DATABASE_URL.startswith("sqlite")

# sqlite needs check_same_thread=False for the FastAPI dev server
connect_args = {"check_same_thread": False} if is_sqlite else {}

# Serverless Postgres (Neon) closes idle connections; pre-ping + recycle
# keeps pooled connections healthy without leaking sockets.
engine_kwargs = {"connect_args": connect_args, "pool_pre_ping": not is_sqlite}
if not is_sqlite:
    engine_kwargs.update({"pool_recycle": 300, "pool_size": 5, "max_overflow": 5})

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
