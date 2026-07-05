import jwt
import datetime
import numpy as np
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.config import settings
from backend.api.auth import get_password_hash, verify_password, create_access_token
from backend.database.connection import Base
from backend.database.models import Student, Department
import backend.services.recognition as rec

# 1. Test Cryptography & Auth Helpers
def test_password_hashing():
    password = "MySecurePassword123"
    hashed = get_password_hash(password)
    assert hashed != password
    assert verify_password(password, hashed) is True
    assert verify_password("wrong_password", hashed) is False

def test_jwt_token_creation():
    payload = {"sub": "testuser", "role": "admin"}
    token = create_access_token(data=payload, expires_delta=datetime.timedelta(minutes=10))
    assert isinstance(token, str)
    
    # Verify token decoding
    decoded = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert decoded["sub"] == "testuser"
    assert decoded["role"] == "admin"
    assert "exp" in decoded

# 2. Test DB Model Creation (using in-memory SQLite)
@pytest.fixture
def db_session():
    # Use in-memory SQLite engine for fast testing isolation
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()

def test_student_and_department_models(db_session):
    # Add department
    dept = Department(name="Computer Science", code="CSE")
    db_session.add(dept)
    db_session.commit()
    
    # Add student
    student = Student(name="John Doe", roll_number="CSE-2026-001", department_id=dept.id)
    db_session.add(student)
    db_session.commit()
    
    # Query back
    fetched_student = db_session.query(Student).filter(Student.roll_number == "CSE-2026-001").first()
    assert fetched_student is not None
    assert fetched_student.name == "John Doe"
    assert fetched_student.department.code == "CSE"

# 3. Test Cosine Similarity face matching cache logic
def test_matching_algorithm():
    # Seed fake student embeddings cache directly on the module namespace
    # Create two dummy normalized embeddings
    vector_a = np.array([1.0] + [0.0] * 127, dtype=np.float32) # Normalized
    vector_b = np.array([0.0] + [1.0] * 127, dtype=np.float32) # Orthogonal to A
    vector_a_similar = np.array([0.9] + [0.1] * 127, dtype=np.float32) # Highly similar to A
    vector_a_similar = vector_a_similar / np.linalg.norm(vector_a_similar)

    rec.STUDENT_CACHE = {
        1: {
            "name": "Alice Smith",
            "roll_number": "CSE-001",
            "department": "CSE",
            "embeddings": [vector_a]
        }
    }
    
    # Match with identical embedding
    match_res = rec.match_face(vector_a, threshold=0.38)
    assert match_res["matched"] is True
    assert match_res["student_id"] == 1
    assert match_res["name"] == "Alice Smith"
    
    # Match with highly similar embedding (should pass threshold 0.38)
    match_res_sim = rec.match_face(vector_a_similar, threshold=0.38)
    assert match_res_sim["matched"] is True
    
    # Match with orthogonal embedding (should fail threshold 0.38)
    match_res_diff = rec.match_face(vector_b, threshold=0.38)
    assert match_res_diff["matched"] is False
