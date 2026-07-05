import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.database.connection import get_db
from backend.database.models import Attendance, Student, Department, Subject, User
from backend.api.auth import get_current_user, get_admin_user
from backend.services.attendance import manual_attendance_override
from backend.services.reports import generate_csv_report, generate_excel_report, generate_pdf_report

router = APIRouter(prefix="/attendance", tags=["Attendance"])

def get_filtered_attendance_records(
    db: Session,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    department_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    roll_number: Optional[str] = None,
    student_name: Optional[str] = None
):
    query = db.query(Attendance).join(Student)
    
    if start_date:
        query = query.filter(Attendance.date >= datetime.datetime.strptime(start_date, "%Y-%m-%d").date())
    if end_date:
        query = query.filter(Attendance.date <= datetime.datetime.strptime(end_date, "%Y-%m-%d").date())
    if department_id:
        query = query.filter(Student.department_id == department_id)
    if subject_id:
        query = query.filter(Attendance.subject_id == subject_id)
    if roll_number:
        query = query.filter(Student.roll_number.ilike(f"%{roll_number}%"))
    if student_name:
        query = query.filter(Student.name.ilike(f"%{student_name}%"))
        
    return query.order_by(Attendance.date.desc(), Attendance.time.desc()).all()

@router.get("/")
def get_attendance(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    department_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    roll_number: Optional[str] = None,
    student_name: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user)
):
    records = get_filtered_attendance_records(
        db, start_date, end_date, department_id, subject_id, roll_number, student_name
    )
    
    total = len(records)
    paginated_records = records[skip : skip + limit]
    
    return {
        "total": total,
        "records": [
            {
                "id": r.id,
                "student_id": r.student_id,
                "student_name": r.student.name,
                "roll_number": r.student.roll_number,
                "department": r.student.department.name if r.student.department else "N/A",
                "subject": r.subject.name if r.subject else "N/A",
                "date": r.date.isoformat(),
                "time": r.time.strftime("%H:%M:%S"),
                "status": r.status,
                "confidence": r.confidence,
                "location": r.location
            } for r in paginated_records
        ]
    }

@router.post("/manual")
def mark_manual_attendance(
    student_id: int,
    date: str,
    time: str,
    subject_id: Optional[int] = None,
    location: Optional[str] = None,
    status: str = "present",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    res = manual_attendance_override(
        db=db,
        student_id=student_id,
        date_str=date,
        time_str=time,
        subject_id=subject_id,
        faculty_id=current_user.id,
        location=location,
        status=status
    )
    
    if not res["success"]:
        raise HTTPException(status_code=400, detail=res["error"])
    return res

@router.get("/export")
def export_attendance(
    format: str = Query("csv", regex="^(csv|excel|pdf)$"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    department_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    roll_number: Optional[str] = None,
    student_name: Optional[str] = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user)
):
    records = get_filtered_attendance_records(
        db, start_date, end_date, department_id, subject_id, roll_number, student_name
    )
    
    formatted_records = [
        {
            "date": r.date.isoformat(),
            "time": r.time.strftime("%H:%M:%S"),
            "student_name": r.student.name,
            "roll_number": r.student.roll_number,
            "department": r.student.department.name if r.student.department else "N/A",
            "subject": r.subject.name if r.subject else "N/A",
            "status": r.status,
            "confidence": r.confidence,
            "location": r.location
        } for r in records
    ]
    
    if format == "csv":
        csv_data = generate_csv_report(formatted_records)
        response = StreamingResponse(iter([csv_data]), media_type="text/csv")
        response.headers["Content-Disposition"] = "attachment; filename=attendance_report.csv"
        return response
        
    elif format == "excel":
        excel_buffer = generate_excel_report(formatted_records)
        response = StreamingResponse(excel_buffer, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        response.headers["Content-Disposition"] = "attachment; filename=attendance_report.xlsx"
        return response
        
    elif format == "pdf":
        pdf_buffer = generate_pdf_report(formatted_records)
        response = StreamingResponse(pdf_buffer, media_type="application/pdf")
        response.headers["Content-Disposition"] = "attachment; filename=attendance_report.pdf"
        return response

@router.get("/analytics/dashboard")
def get_dashboard_analytics(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    """
    Fetches analytics cards, weekly graphs, department graphs, and logs.
    """
    today = datetime.date.today()
    
    # Total Active Students
    total_students = db.query(Student).filter(Student.status == "active").count()
    
    # Present / Late / Absent Today
    present_today = db.query(Attendance.student_id).filter(
        Attendance.date == today,
        Attendance.status == "present"
    ).distinct().count()
    
    late_today = db.query(Attendance.student_id).filter(
        Attendance.date == today,
        Attendance.status == "late"
    ).distinct().count()
    
    total_present = present_today + late_today
    absent_today = max(0, total_students - total_present)
    
    attendance_rate = (total_present / total_students * 100) if total_students > 0 else 0
    
    # Average recognition confidence today
    avg_confidence = db.query(func.avg(Attendance.confidence)).filter(Attendance.date == today).scalar() or 0.0
    
    # Recent recognition logs
    recent_attendance = db.query(Attendance).order_by(Attendance.date.desc(), Attendance.time.desc()).limit(10).all()
    
    # Weekly attendance trends (last 7 days)
    weekly_trends = []
    for i in range(6, -1, -1):
        day = today - datetime.timedelta(days=i)
        day_present = db.query(Attendance.student_id).filter(Attendance.date == day).distinct().count()
        day_absent = max(0, total_students - day_present)
        weekly_trends.append({
            "date": day.strftime("%a (%m/%d)"),
            "Present": day_present,
            "Absent": day_absent,
            "rate": (day_present / total_students * 100) if total_students > 0 else 0
        })
        
    # Department-wise stats today
    departments = db.query(Department).all()
    department_stats = []
    for dept in departments:
        dept_students = db.query(Student).filter(Student.department_id == dept.id, Student.status == "active").count()
        dept_present = db.query(Attendance.student_id).join(Student).filter(
            Student.department_id == dept.id,
            Attendance.date == today
        ).distinct().count()
        
        rate = (dept_present / dept_students * 100) if dept_students > 0 else 0
        department_stats.append({
            "department": dept.code,
            "Present": dept_present,
            "Total": dept_students,
            "rate": round(rate, 1)
        })
        
    return {
        "summary": {
            "total_students": total_students,
            "present_today": present_today,
            "late_today": late_today,
            "absent_today": absent_today,
            "attendance_rate": round(attendance_rate, 1),
            "avg_confidence": round(avg_confidence, 1)
        },
        "weekly_trends": weekly_trends,
        "department_stats": department_stats,
        "recent_logs": [
            {
                "id": r.id,
                "student_name": r.student.name,
                "roll_number": r.student.roll_number,
                "department": r.student.department.code if r.student.department else "N/A",
                "time": r.time.strftime("%H:%M:%S"),
                "status": r.status,
                "confidence": round(r.confidence, 1)
            } for r in recent_attendance
        ]
    }
