from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.database.models import Department, Subject
from backend.api.auth import get_admin_user, get_current_user

router = APIRouter(tags=["Departments & Subjects"])

# Schemas
class DepartmentBase(BaseModel):
    name: str
    code: str

class DepartmentResponse(DepartmentBase):
    id: int
    class Config:
        from_attributes = True

class SubjectBase(BaseModel):
    name: str
    code: str
    department_id: int

class SubjectResponse(SubjectBase):
    id: int
    class Config:
        from_attributes = True

# Department Routes
@router.get("/departments", response_model=List[DepartmentResponse])
def get_departments(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return db.query(Department).all()

@router.post("/departments", response_model=DepartmentResponse, status_code=status.HTTP_201_CREATED)
def create_department(dept: DepartmentBase, db: Session = Depends(get_db), admin: dict = Depends(get_admin_user)):
    existing = db.query(Department).filter(Department.code == dept.code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Department code already exists")
    db_dept = Department(name=dept.name, code=dept.code)
    db.add(db_dept)
    db.commit()
    db.refresh(db_dept)
    return db_dept

@router.delete("/departments/{dept_id}")
def delete_department(dept_id: int, db: Session = Depends(get_db), admin: dict = Depends(get_admin_user)):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    db.delete(dept)
    db.commit()
    return {"success": True, "message": "Department deleted successfully"}

# Subject Routes
@router.get("/subjects", response_model=List[SubjectResponse])
def get_subjects(
    department_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user)
):
    query = db.query(Subject)
    if department_id:
        query = query.filter(Subject.department_id == department_id)
    return query.all()

@router.post("/subjects", response_model=SubjectResponse, status_code=status.HTTP_201_CREATED)
def create_subject(subj: SubjectBase, db: Session = Depends(get_db), admin: dict = Depends(get_admin_user)):
    dept = db.query(Department).filter(Department.id == subj.department_id).first()
    if not dept:
        raise HTTPException(status_code=400, detail="Department does not exist")
    existing = db.query(Subject).filter(Subject.code == subj.code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Subject code already exists")
        
    db_subj = Subject(name=subj.name, code=subj.code, department_id=subj.department_id)
    db.add(db_subj)
    db.commit()
    db.refresh(db_subj)
    return db_subj

@router.delete("/subjects/{subj_id}")
def delete_subject(subj_id: int, db: Session = Depends(get_db), admin: dict = Depends(get_admin_user)):
    subj = db.query(Subject).filter(Subject.id == subj_id).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found")
    db.delete(subj)
    db.commit()
    return {"success": True, "message": "Subject deleted successfully"}
