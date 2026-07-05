import base64
import time
import uuid
import os
import cv2
import numpy as np
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
from sqlalchemy.orm import Session
from loguru import logger

from backend.database.connection import get_db
from backend.database.models import UnknownFace
from backend.services.embeddings import detect_faces, get_face_embedding, check_face_quality, enhance_low_light
from backend.services.recognition import match_face
from backend.services.attendance import mark_student_present
from backend.config import settings

router = APIRouter(prefix="/ws", tags=["Real-time Recognition"])

# Cooldown to prevent disk/DB flooding with unknown face records (e.g. 5 seconds)
UNKNOWN_COOLDOWN_SECONDS = 5.0
last_unknown_save_time = 0.0

@router.websocket("/recognize")
async def websocket_endpoint(websocket: WebSocket, db: Session = Depends(get_db)):
    """
    Handles streaming WebSocket connection from the frontend webcam.
    Processes frames in real-time, marks attendance, captures unknown faces,
    and returns bounding box coordinates + metadata.
    """
    global last_unknown_save_time
    await websocket.accept()
    logger.info("Real-time webcam WebSocket connection accepted.")

    try:
        while True:
            # Receive text data (JSON)
            data = await websocket.receive_json()
            
            frame_data = data.get("image")
            subject_id = data.get("subject_id")
            faculty_id = data.get("faculty_id")
            location = data.get("location", "Main Gate")
            threshold = data.get("threshold")  # Optional override

            if not frame_data:
                await websocket.send_json({"error": "No image data received"})
                continue

            start_time = time.time()

            # Decode Base64 JPEG frame
            try:
                if "," in frame_data:
                    frame_data = frame_data.split(",")[1]
                img_bytes = base64.b64decode(frame_data)
                nparr = np.frombuffer(img_bytes, np.uint8)
                img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            except Exception as e:
                logger.error(f"Failed to decode base64 image: {e}")
                await websocket.send_json({"error": "Failed to decode image"})
                continue

            if img is None:
                await websocket.send_json({"error": "Decoded image is null"})
                continue

            # Optional Pre-processing: Low light enhancement if mean pixel intensity is low
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            if np.mean(gray) < 40.0:
                img = enhance_low_light(img)

            # Detect all faces in frame
            faces = detect_faces(img)
            processed_faces = []

            for face in faces:
                box = face["box"]
                landmarks = face["landmarks"]
                score = face["score"]

                # Face quality checks
                quality = check_face_quality(img, box)
                if not quality["passed"]:
                    processed_faces.append({
                        "box": box,
                        "matched": False,
                        "name": "Quality Failed",
                        "confidence": 0.0,
                        "reason": quality["reason"]
                    })
                    continue

                # Face recognizer alignment & feature extraction
                embedding = get_face_embedding(img, landmarks)
                
                # Match against database cache
                match_result = match_face(embedding, threshold=threshold)
                
                if match_result["matched"]:
                    # Mark attendance
                    student_id = match_result["student_id"]
                    attendance_res = mark_student_present(
                        db=db,
                        student_id=student_id,
                        confidence=match_result["confidence"],
                        subject_id=subject_id,
                        faculty_id=faculty_id,
                        location=location
                    )
                    
                    processed_faces.append({
                        "box": box,
                        "matched": True,
                        "name": match_result["name"],
                        "roll_number": match_result["roll_number"],
                        "department": match_result["department"],
                        "confidence": match_result["confidence"],
                        "attendance_status": attendance_res.get("status", "error"),
                        "reason": "OK"
                    })
                else:
                    # Face is unknown. Save image with a cooldown check
                    current_time = time.time()
                    saved_to_db = False
                    
                    if (current_time - last_unknown_save_time) > UNKNOWN_COOLDOWN_SECONDS:
                        last_unknown_save_time = current_time
                        try:
                            # Crop the face ROI
                            x, y, w, h = box
                            x_start, y_start = max(0, x), max(0, y)
                            x_end, y_end = min(img.shape[1], x+w), min(img.shape[0], y+h)
                            face_crop = img[y_start:y_end, x_start:x_end]
                            
                            if face_crop.size > 0:
                                filename = f"unknown_{int(current_time)}_{uuid.uuid4().hex[:8]}.jpg"
                                file_path = os.path.join(settings.UPLOADS_DIR, "unknown", filename)
                                cv2.imwrite(file_path, face_crop)
                                
                                # Insert database record
                                relative_path = os.path.join("unknown", filename)
                                db_unknown = UnknownFace(
                                    image_path=relative_path,
                                    confidence=match_result["confidence"],
                                    status="pending"
                                )
                                db.add(db_unknown)
                                db.commit()
                                saved_to_db = True
                                logger.info(f"Saved unknown face crop: {relative_path}")
                        except Exception as ex:
                            logger.error(f"Failed to save unknown face: {ex}")
                            
                    processed_faces.append({
                        "box": box,
                        "matched": False,
                        "name": "Unknown",
                        "confidence": match_result["confidence"],
                        "reason": "Cosine similarity below threshold",
                        "saved_unknown_log": saved_to_db
                    })

            end_time = time.time()
            fps = 1.0 / (end_time - start_time) if (end_time - start_time) > 0 else 0.0

            # Send results back to client
            await websocket.send_json({
                "fps": round(fps, 1),
                "faces": processed_faces
            })

    except WebSocketDisconnect:
        logger.info("Real-time webcam WebSocket disconnected.")
    except Exception as e:
        logger.error(f"WebSocket connection error: {e}")
