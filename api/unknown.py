import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from loguru import logger

from backend.database.connection import get_db
from backend.database.models import UnknownFace
from backend.api.auth import get_admin_user
from backend.config import settings

router = APIRouter(prefix="/unknown", tags=["Unknown Faces Review"])

@router.get("/")
def get_unknown_faces(
    status: Optional[str] = "pending",
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    admin: dict = Depends(get_admin_user)
):
    query = db.query(UnknownFace)
    if status:
        query = query.filter(UnknownFace.status == status)
        
    total = query.count()
    faces = query.order_by(UnknownFace.timestamp.desc()).offset(skip).limit(limit).all()
    
    return {
        "total": total,
        "faces": [
            {
                "id": f.id,
                "image_path": f.image_path,
                "timestamp": f.timestamp.isoformat(),
                "confidence": round(f.confidence, 1),
                "status": f.status
            } for f in faces
        ]
    }

@router.put("/{face_id}/dismiss")
def dismiss_unknown_face(
    face_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(get_admin_user)
):
    face = db.query(UnknownFace).filter(UnknownFace.id == face_id).first()
    if not face:
        raise HTTPException(status_code=404, detail="Record not found")
        
    face.status = "dismissed"
    db.commit()
    return {"success": True, "message": "Unknown face dismissed successfully"}

@router.delete("/{face_id}")
def delete_unknown_face(
    face_id: int,
    db: Session = Depends(get_db),
    admin: dict = Depends(get_admin_user)
):
    face = db.query(UnknownFace).filter(UnknownFace.id == face_id).first()
    if not face:
        raise HTTPException(status_code=404, detail="Record not found")
        
    # Delete image file from disk
    file_path = os.path.join(settings.UPLOADS_DIR, face.image_path)
    if os.path.exists(file_path):
        try:
            os.remove(file_path)
        except Exception as e:
            logger.error(f"Error removing unknown face file: {e}")
            
    db.delete(face)
    db.commit()
    return {"success": True, "message": "Record and face image deleted successfully"}
