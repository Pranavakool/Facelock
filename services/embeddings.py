import os
import urllib.request
import cv2
import numpy as np
from loguru import logger

# Paths to models
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "models")
os.makedirs(MODELS_DIR, exist_ok=True)

YUNET_PATH = os.path.join(MODELS_DIR, "face_detection_yunet_2023mar.onnx")
SFACE_PATH = os.path.join(MODELS_DIR, "face_recognition_sface_2021dec.onnx")

# Download URLs
YUNET_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"
SFACE_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx"

def download_model(url: str, dest_path: str):
    """Downloads a file from a URL to a destination path if it doesn't exist."""
    if not os.path.exists(dest_path):
        logger.info(f"Downloading model from {url} to {dest_path}...")
        try:
            urllib.request.urlretrieve(url, dest_path)
            logger.info("Download completed successfully.")
        except Exception as e:
            logger.error(f"Failed to download model from {url}. Error: {e}")
            raise e

# Make sure models are downloaded
download_model(YUNET_URL, YUNET_PATH)
download_model(SFACE_URL, SFACE_PATH)

# Initialize OpenCV face detector and face recognizer
# We initialize them as lazy singletons or load them on call
class FaceModelLoader:
    _detector = None
    _recognizer = None

    @classmethod
    def get_detector(cls, width=320, height=240):
        # We can re-initialize input size if changed
        if cls._detector is None:
            logger.info("Initializing YuNet Face Detector...")
            cls._detector = cv2.FaceDetectorYN.create(
                model=YUNET_PATH,
                config="",
                input_size=(width, height),
                score_threshold=0.8,
                nms_threshold=0.3,
                top_k=10,
                backend_id=cv2.dnn.DNN_BACKEND_OPENCV,
                target_id=cv2.dnn.DNN_TARGET_CPU
            )
        else:
            cls._detector.setInputSize((width, height))
        return cls._detector

    @classmethod
    def get_recognizer(cls):
        if cls._recognizer is None:
            logger.info("Initializing SFace Face Recognizer...")
            cls._recognizer = cv2.FaceRecognizerSF.create(
                model=SFACE_PATH,
                config="",
                backend_id=cv2.dnn.DNN_BACKEND_OPENCV,
                target_id=cv2.dnn.DNN_TARGET_CPU
            )
        return cls._recognizer

def detect_faces(image: np.ndarray, min_confidence: float = 0.8) -> list:
    """
    Detects faces in an image using YuNet.
    Returns a list of dicts: {"box": [x, y, w, h], "landmarks": [...], "score": float}
    """
    h, w = image.shape[:2]
    detector = FaceModelLoader.get_detector(width=w, height=h)
    
    retval, faces = detector.detect(image)
    if not retval or faces is None:
        return []

    results = []
    for face in faces:
        # face contains 15 elements: x, y, w, h, and 10 landmark points, plus a confidence score
        box = [int(x) for x in face[0:4]]
        landmarks = [float(x) for x in face[4:14]]
        score = float(face[14])
        
        if score >= min_confidence:
            results.append({
                "box": box,
                "landmarks": landmarks,
                "score": score
            })
    return results

def get_face_embedding(image: np.ndarray, landmarks: list) -> np.ndarray:
    """
    Aligns the face and extracts the 128-dimensional embedding vector.
    """
    recognizer = FaceModelLoader.get_recognizer()
    
    # Format landmarks array back into float32 numpy array
    landmarks_np = np.array(landmarks, dtype=np.float32).reshape(1, 10)
    
    # Align and crop face
    aligned_face = recognizer.alignCrop(image, landmarks_np)
    
    # Extract feature
    feature = recognizer.feature(aligned_face)
    return feature[0]  # Return 1D array of size 128

def check_face_quality(image: np.ndarray, box: list) -> dict:
    """
    Performs quality checks: blur detection, low-light detection, and face size check.
    Returns: {"passed": bool, "blur_score": float, "is_blurry": bool, "low_light": bool, "reason": str}
    """
    x, y, w, h = box
    # Ensure indices are within bounds
    x_start = max(0, x)
    y_start = max(0, y)
    x_end = min(image.shape[1], x + w)
    y_end = min(image.shape[0], y + h)
    
    face_roi = image[y_start:y_end, x_start:x_end]
    if face_roi.size == 0:
        return {"passed": False, "reason": "Face crop is empty"}

    # 1. Size check
    if w < 60 or h < 60:
        return {"passed": False, "reason": "Face is too small (below 60x60)"}

    # Convert to grayscale for contrast & blur checks
    gray_roi = cv2.cvtColor(face_roi, cv2.COLOR_BGR2GRAY)

    # 2. Blur check (Laplacian variance)
    # Variance of Laplacian represents image focus
    lap_var = cv2.Laplacian(gray_roi, cv2.CV_64F).var()
    is_blurry = lap_var < 50.0  # Threshold of 50 is standard for face alignment

    # 3. Brightness/Low light check
    mean_brightness = np.mean(gray_roi)
    is_low_light = mean_brightness < 40.0  # 0 to 255 scale

    passed = not is_blurry and not is_low_light

    reason = ""
    if is_blurry:
        reason += "Image is too blurry. "
    if is_low_light:
        reason += "Lighting is too low. "

    return {
        "passed": passed,
        "blur_score": lap_var,
        "is_blurry": is_blurry,
        "low_light": is_low_light,
        "reason": reason.strip() if not passed else "OK"
    }

def enhance_low_light(image: np.ndarray) -> np.ndarray:
    """
    Enhances low light conditions using CLAHE on the L channel of LUV/LAB color space.
    """
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    l_channel, a_channel, b_channel = cv2.split(lab)
    
    # Apply CLAHE
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    cl = clahe.apply(l_channel)
    
    # Merge and convert back to BGR
    merged = cv2.merge((cl, a_channel, b_channel))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)
