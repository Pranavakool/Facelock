import datetime
from sqlalchemy.orm import Session
from loguru import logger
from backend.database.models import Attendance, Student, Subject, User

def mark_student_present(
    db: Session,
    student_id: int,
    confidence: float,
    subject_id: int = None,
    faculty_id: int = None,
    location: str = None
) -> dict:
    """
    Marks a student as present for the current day.
    Prevents duplicates if already marked today (optionally for a specific subject if provided,
    otherwise overall daily attendance).
    """
    try:
        today = datetime.date.today()
        now = datetime.datetime.now().time()
        
        # Check if already marked present today
        # If subject is specified, check duplication for that subject.
        # Otherwise, check duplication for general daily check-in (subject is null).
        query = db.query(Attendance).filter(
            Attendance.student_id == student_id,
            Attendance.date == today
        )
        
        if subject_id is not None:
            query = query.filter(Attendance.subject_id == subject_id)
        else:
            query = query.filter(Attendance.subject_id.is_(None))
            
        existing_record = query.first()
        
        if existing_record:
            logger.info(f"Student ID {student_id} already checked in today at {existing_record.time}.")
            return {
                "success": True,
                "status": "already_marked",
                "record": {
                    "id": existing_record.id,
                    "date": existing_record.date.isoformat(),
                    "time": existing_record.time.isoformat(),
                    "status": existing_record.status
                }
            }
            
        # Determine status (e.g. late check-in if after 9:15 AM)
        # For simplicity, default to "present" but can be customized based on subject schedule
        status = "present"
        current_hour = datetime.datetime.now().hour
        current_minute = datetime.datetime.now().minute
        if current_hour > 9 or (current_hour == 9 and current_minute > 15):
            status = "late"
            
        new_attendance = Attendance(
            student_id=student_id,
            date=today,
            time=now,
            subject_id=subject_id,
            faculty_id=faculty_id,
            location=location,
            confidence=confidence,
            status=status
        )
        
        db.add(new_attendance)
        db.commit()
        db.refresh(new_attendance)
        
        logger.info(f"Marked student ID {student_id} as {status} (confidence: {confidence:.2f}%).")
        return {
            "success": True,
            "status": "marked_now",
            "record": {
                "id": new_attendance.id,
                "date": new_attendance.date.isoformat(),
                "time": new_attendance.time.isoformat(),
                "status": new_attendance.status
            }
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error marking attendance for student ID {student_id}: {e}")
        return {"success": False, "error": str(e)}

def manual_attendance_override(
    db: Session,
    student_id: int,
    date_str: str,
    time_str: str,
    subject_id: int = None,
    faculty_id: int = None,
    location: str = None,
    status: str = "present"
) -> dict:
    """
    Allows admin or faculty to manually log or correct attendance for any student.
    """
    try:
        record_date = datetime.datetime.strptime(date_str, "%Y-%m-%d").date()
        record_time = datetime.datetime.strptime(time_str, "%H:%M:%S").time()
        
        # Check if record already exists to overwrite/update, otherwise create new
        query = db.query(Attendance).filter(
            Attendance.student_id == student_id,
            Attendance.date == record_date
        )
        if subject_id is not None:
            query = query.filter(Attendance.subject_id == subject_id)
        else:
            query = query.filter(Attendance.subject_id.is_(None))
            
        record = query.first()
        
        if record:
            record.time = record_time
            record.status = status
            record.location = location
            record.faculty_id = faculty_id
            record.confidence = 100.0  # Manual override is 100% confident
            db.commit()
            action = "updated"
        else:
            record = Attendance(
                student_id=student_id,
                date=record_date,
                time=record_time,
                subject_id=subject_id,
                faculty_id=faculty_id,
                location=location,
                confidence=100.0,
                status=status
            )
            db.add(record)
            db.commit()
            action = "created"
            
        db.refresh(record)
        return {
            "success": True,
            "action": action,
            "record_id": record.id
        }
    except Exception as e:
        db.rollback()
        logger.error(f"Error overriding attendance: {e}")
        return {"success": False, "error": str(e)}
