import os
import uuid
import cv2
import numpy as np
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session
from loguru import logger

from backend.database.connection import get_db
from backend.database.models import Student, Embedding, Department
from backend.api.auth import get_admin_user, get_current_user
from backend.config import settings
from backend.services.embeddings import detect_faces, get_face_embedding, check_face_quality
from backend.services.recognition import update_single_student_cache

router = APIRouter(prefix="/students", tags=["Students"])

@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_student(
    name: str = Form(...),
    roll_number: str = Form(...),
    department_id: int = Form(...),
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    admin: dict = Depends(get_admin_user)
):
    """
    Registers a new student, performs quality checks on uploaded face images,
    saves the image files, extracts embeddings, and caches the student.
    """
    # 1. Validation
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(status_code=400, detail="Department does not exist")
        
    existing_student = db.query(Student).filter(Student.roll_number == roll_number).first()
    if existing_student:
        raise HTTPException(status_code=400, detail=f"Student with roll number {roll_number} already registered")

    if not files or len(files) == 0:
        raise HTTPException(status_code=400, detail="At least one face image is required")

    # Save student initially
    new_student = Student(
        name=name,
        roll_number=roll_number,
        department_id=department_id,
        status="active"
    )
    db.add(new_student)
    db.commit()
    db.refresh(new_student)

    # 2. Process face images
    successful_embeddings = 0
    errors = []

    student_upload_dir = os.path.join(settings.UPLOADS_DIR, "students", str(new_student.id))
    os.makedirs(student_upload_dir, exist_ok=True)

    for idx, file in enumerate(files):
        try:
            # Read file bytes
            contents = await file.read()
            nparr = np.frombuffer(contents, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                errors.append(f"File {file.filename} is not a valid image.")
                continue

            # Detect faces
            faces = detect_faces(img)
            if len(faces) == 0:
                errors.append(f"File {file.filename}: No face detected.")
                continue
            if len(faces) > 1:
                errors.append(f"File {file.filename}: Multiple faces detected (only one face per photo is allowed).")
                continue

            face = faces[0]
            # Quality check
            quality = check_face_quality(img, face["box"])
            if not quality["passed"]:
                errors.append(f"File {file.filename}: Quality check failed - {quality['reason']}")
                continue

            # Save the file
            file_ext = os.path.splitext(file.filename)[1] or ".jpg"
            filename = f"face_{idx}_{uuid.uuid4().hex}{file_ext}"
            file_path = os.path.join(student_upload_dir, filename)
            cv2.imwrite(file_path, img)

            # Get embedding
            emb_vector = get_face_embedding(img, face["landmarks"])
            
            # Save embedding
            new_embedding = Embedding(
                student_id=new_student.id,
                face_image_path=os.path.relpath(file_path, settings.UPLOADS_DIR),
            )
            # Use property setter to store JSON
            new_embedding.embedding_vector = emb_vector.tolist()
            db.add(new_embedding)
            successful_embeddings += 1
            
        except Exception as e:
            logger.error(f"Error processing upload {file.filename}: {e}")
            errors.append(f"File {file.filename}: Unexpected error - {str(e)}")

    if successful_embeddings == 0:
        # If no images were successfully processed, rollback student creation
        db.delete(new_student)
        db.commit()
        # Clean up student folder
        try:
            os.rmdir(student_upload_dir)
        except:
            pass
        raise HTTPException(
            status_code=400, 
            detail={"message": "Failed to enroll student. No uploaded images passed quality/detection checks.", "errors": errors}
        )

    db.commit()
    # Update recognition in-memory cache
    update_single_student_cache(db, new_student.id)
    
    return {
        "success": True,
        "message": f"Registered student '{name}' with {successful_embeddings} face(s).",
        "errors": errors if errors else None,
        "student_id": new_student.id
    }

@router.get("/")
def get_students(
    search: Optional[str] = None,
    department_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    query = db.query(Student)
    if search:
        query = query.filter(
            (Student.name.ilike(f"%{search}%")) | 
            (Student.roll_number.ilike(f"%{search}%"))
        )
    if department_id:
        query = query.filter(Student.department_id == department_id)
        
    total = query.count()
    students = query.offset(skip).limit(limit).all()
    
    return {
        "total": total,
        "students": [
            {
                "id": s.id,
                "name": s.name,
                "roll_number": s.roll_number,
                "department_id": s.department_id,
                "department_name": s.department.name if s.department else "N/A",
                "status": s.status,
                "faces_count": len(s.embeddings),
                "created_at": s.created_at.isoformat()
            } for s in students
        ]
    }

@router.get("/{student_id}")
def get_student_detail(
    student_id: int,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
        
    return {
        "id": student.id,
        "name": student.name,
        "roll_number": student.roll_number,
        "department_id": student.department_id,
        "department_name": student.department.name if student.department else "N/A",
        "status": student.status,
        "created_at": student.created_at.isoformat(),
        "faces": [
            {
                "id": emb.id,
                "face_image_path": emb.face_image_path,
                "created_at": emb.created_at.isoformat()
            } for emb in student.embeddings
        ]
    }

@router.put("/{student_id}")
def update_student(
    student_id: int,
    name: str = Form(...),
    department_id: int = Form(...),
    status: str = Form("active"),
    db: Session = Depends(get_db),
    admin: dict = Depends(get_admin_user)
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
        
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(status_code=400, detail="Department does not exist")
        
    student.name = name
    student.department_id = department_id
    student.status = status
    db.commit()
    
    # Update cache
    update_single_student_cache(db, student_id)
    
    return {"success": True, "message": "Student details updated successfully"}

@router.delete("/{student_id}")
def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(get_admin_user)
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
        
    # Delete student uploads folder
    student_upload_dir = os.path.join(settings.UPLOADS_DIR, "students", str(student_id))
    if os.path.exists(student_upload_dir):
        try:
            for file in os.listdir(student_upload_dir):
                os.remove(os.path.join(student_upload_dir, file))
            os.rmdir(student_upload_dir)
        except Exception as e:
            logger.error(f"Error cleaning student files: {e}")
            
    db.delete(student)
    db.commit()
    
    # Update cache
    update_single_student_cache(db, student_id)
    
    return {"success": True, "message": "Student deleted successfully"}
