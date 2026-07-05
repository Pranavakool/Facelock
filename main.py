import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from loguru import logger

from backend.config import settings
from backend.database.connection import init_db, SessionLocal
from backend.database.models import User, Department, Subject
from backend.api import auth, students, departments_subjects, attendance, websocket, unknown
from backend.api.auth import get_password_hash
from backend.services.recognition import reload_student_cache

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Real-Time Face Recognition Attendance System Backend with ONNX models",
    version="1.0.0"
)

# Configure CORS to allow frontend origin connections
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust for production configurations
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(students.router, prefix=settings.API_V1_STR)
app.include_router(departments_subjects.router, prefix=settings.API_V1_STR)
app.include_router(attendance.router, prefix=settings.API_V1_STR)
app.include_router(unknown.router, prefix=settings.API_V1_STR)
app.include_router(websocket.router, prefix=settings.API_V1_STR)

# Serve uploaded student and unknown face images
app.mount("/uploads", StaticFiles(directory=settings.UPLOADS_DIR), name="uploads")

def bootstrap_database():
    """
    Initializes database tables, generates a default admin user,
    and seeds sample departments & subjects for testing.
    """
    logger.info("Initializing database schema...")
    init_db()
    
    db = SessionLocal()
    try:
        # Check if default admin exists, if not, create it
        admin_user = db.query(User).filter(User.username == settings.DEFAULT_ADMIN_USERNAME).first()
        if not admin_user:
            logger.info("Seeding default Administrator account...")
            hashed_pwd = get_password_hash(settings.DEFAULT_ADMIN_PASSWORD)
            new_admin = User(
                username=settings.DEFAULT_ADMIN_USERNAME,
                password_hash=hashed_pwd,
                role="admin"
            )
            db.add(new_admin)
            db.commit()
            logger.info(f"Default admin user created: {settings.DEFAULT_ADMIN_USERNAME} / {settings.DEFAULT_ADMIN_PASSWORD}")
            
        # Seed default Department if none exist
        if db.query(Department).count() == 0:
            logger.info("Seeding default Department and Subjects...")
            cs_dept = Department(name="Computer Science & Engineering", code="CSE")
            ece_dept = Department(name="Electronics & Communication Engineering", code="ECE")
            db.add(cs_dept)
            db.add(ece_dept)
            db.commit()
            
            # Add subjects for CSE
            ml_sub = Subject(name="Machine Learning", code="CS-401", department_id=cs_dept.id)
            db.add(ml_sub)
            cv_sub = Subject(name="Computer Vision", code="CS-402", department_id=cs_dept.id)
            db.add(cv_sub)
            db.commit()
            
            logger.info("Sample departments and subjects successfully seeded.")
            
        # Reload student face recognition cache
        reload_student_cache(db)
        
    except Exception as e:
        logger.error(f"Error during database bootstrapping: {e}")
    finally:
        db.close()

@app.on_event("startup")
def startup_event():
    logger.info("Starting up FastAPI application...")
    bootstrap_database()

@app.on_event("shutdown")
def shutdown_event():
    logger.info("Shutting down FastAPI application...")
