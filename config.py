import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "AI Face Recognition Attendance System"
    API_V1_STR: str = "/api"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-antigravity-attendance-token-key-123456")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./attendance.db")
    
    # Uploads directory
    UPLOADS_DIR: str = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
    
    # Default Admin (for bootstrapping)
    DEFAULT_ADMIN_USERNAME: str = os.getenv("DEFAULT_ADMIN_USERNAME", "admin")
    DEFAULT_ADMIN_PASSWORD: str = os.getenv("DEFAULT_ADMIN_PASSWORD", "admin123")

    class Config:
        case_sensitive = True

settings = Settings()

# Ensure uploads directory structure exists
os.makedirs(settings.UPLOADS_DIR, exist_ok=True)
os.makedirs(os.path.join(settings.UPLOADS_DIR, "students"), exist_ok=True)
os.makedirs(os.path.join(settings.UPLOADS_DIR, "unknown"), exist_ok=True)
