import numpy as np
from sqlalchemy.orm import Session
from loguru import logger
from backend.database.models import Student, Embedding

# Global in-memory cache of registered students
# Key: student_id (int)
# Value: {
#   "name": str,
#   "roll_number": str,
#   "department": str,
#   "embeddings": [np.ndarray] # List of 128-d vectors
# }
STUDENT_CACHE = {}

# Configurable matching threshold for SFace cosine similarity.
# Standard SFace matching threshold for false-acceptance rate of 0.1% is 0.36.
# If cosine similarity >= MATCH_THRESHOLD, it is considered a match.
MATCH_THRESHOLD = 0.38

def reload_student_cache(db: Session):
    """
    Loads all active students and their embeddings from the database into the memory cache.
    Called at backend startup or whenever student registrations change.
    """
    global STUDENT_CACHE
    logger.info("Reloading student face recognition cache...")
    try:
        students = db.query(Student).filter(Student.status == "active").all()
        new_cache = {}
        
        for student in students:
            embeddings_list = []
            for emb in student.embeddings:
                try:
                    # Convert list of floats back to numpy array
                    vector = np.array(emb.embedding_vector, dtype=np.float32)
                    # Normalize vector to speed up cosine similarity (dot product is enough if normalized)
                    norm = np.linalg.norm(vector)
                    if norm > 0:
                        vector = vector / norm
                    embeddings_list.append(vector)
                except Exception as e:
                    logger.error(f"Error loading embedding ID {emb.id} for student {student.name}: {e}")
            
            if embeddings_list:
                new_cache[student.id] = {
                    "name": student.name,
                    "roll_number": student.roll_number,
                    "department": student.department.name if student.department else "N/A",
                    "embeddings": embeddings_list
                }
                
        STUDENT_CACHE = new_cache
        logger.info(f"Successfully cached {len(STUDENT_CACHE)} students for recognition.")
    except Exception as e:
        logger.error(f"Error re-loading student cache: {e}")

def update_single_student_cache(db: Session, student_id: int):
    """
    Updates the cache for a single student (useful after add/edit/delete operations).
    """
    global STUDENT_CACHE
    student = db.query(Student).filter(Student.id == student_id, Student.status == "active").first()
    if not student:
        # If student deleted or deactivated, remove from cache
        if student_id in STUDENT_CACHE:
            del STUDENT_CACHE[student_id]
            logger.info(f"Removed student ID {student_id} from recognition cache.")
        return
        
    embeddings_list = []
    for emb in student.embeddings:
        try:
            vector = np.array(emb.embedding_vector, dtype=np.float32)
            norm = np.linalg.norm(vector)
            if norm > 0:
                vector = vector / norm
            embeddings_list.append(vector)
        except Exception as e:
            logger.error(f"Error parsing embedding for student {student.name}: {e}")
            
    if embeddings_list:
        STUDENT_CACHE[student.id] = {
            "name": student.name,
            "roll_number": student.roll_number,
            "department": student.department.name if student.department else "N/A",
            "embeddings": embeddings_list
        }
        logger.info(f"Updated recognition cache for student: {student.name} (ID: {student_id})")

def match_face(embedding: np.ndarray, threshold: float = None) -> dict:
    """
    Compares the input face embedding against all cached student embeddings.
    Returns: {"matched": bool, "student_id": int, "name": str, "roll_number": str, "department": str, "confidence": float}
    """
    if threshold is None:
        threshold = MATCH_THRESHOLD

    # Ensure input embedding is normalized
    norm = np.linalg.norm(embedding)
    if norm > 0:
        embedding = embedding / norm

    best_student_id = None
    best_score = -1.0
    
    # Iterate through cached student embeddings and calculate Cosine Similarity
    # Since they are normalized, the dot product is exactly the cosine similarity!
    for student_id, data in STUDENT_CACHE.items():
        for cached_vector in data["embeddings"]:
            similarity = float(np.dot(embedding, cached_vector))
            if similarity > best_score:
                best_score = similarity
                best_student_id = student_id
                
    if best_student_id is not None and best_score >= threshold:
        student_data = STUDENT_CACHE[best_student_id]
        # Map similarity score (normally 0.36 to 1.0 for matches) to a human-readable confidence percentage (0 to 100)
        # SFace typical range is [0.3, 0.8] for matches
        confidence = min(99.9, max(50.0, (best_score + 1) * 50.0))  # Scale to %
        
        return {
            "matched": True,
            "student_id": best_student_id,
            "name": student_data["name"],
            "roll_number": student_data["roll_number"],
            "department": student_data["department"],
            "confidence": confidence,
            "score": best_score
        }
        
    return {
        "matched": False,
        "confidence": min(99.9, max(0.0, (best_score + 1) * 50.0)) if best_student_id is not None else 0.0,
        "score": best_score if best_student_id is not None else -1.0
    }
