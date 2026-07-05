import os
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session

# Environment variable to override database location (defaults to local SQLite)
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./attendance.db")

# SQLite settings check: need connect_args for SQLite to handle multi-threading correctly
if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        DATABASE_URL, connect_args={"check_same_thread": False}
    )
else:
    engine = create_engine(DATABASE_URL)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    """
    Database session dependency generator for FastAPI endpoints.
    Ensures that the session is closed after the request is finished.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    """
    Creates all tables in the database if they do not exist.
    """
    Base.metadata.create_all(bind=engine)
