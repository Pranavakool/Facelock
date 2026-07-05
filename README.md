# FaceLock AI | Production-Ready Face Recognition Attendance System

A high-performance, containerized Real-Time Face Recognition Attendance System built with **FastAPI**, **React + Tailwind CSS**, **OpenCV ONNX**, and **PostgreSQL**.

---

## System Architecture

```mermaid
graph TD
    Client[Web Browser Client] -- 1. Stream Video Frames (WebSocket) --> WSGateway[FastAPI WS Endpoint]
    Client -- Manage DB (HTTP REST API) --> APIREST[FastAPI HTTP Routers]
    
    subgraph Backend [FastAPI Service Container]
        WSGateway --> Detection[YuNet Face Detection]
        Detection --> Quality[Face Quality checks]
        Quality --> Extraction[SFace Embedding Extraction]
        Extraction --> Matcher[Cosine Similarity Matcher]
        
        Matcher -- Cache Query --> Cache[(In-Memory Embeddings Cache)]
        Matcher -- Match Hit --> DBWrite[Attendance Service]
        
        APIREST --> CRUD[CRUD Controllers]
        APIREST --> Reports[Reports Exporter]
    end

    subgraph DataStore [Database Container]
        DBWrite --> SQL[(PostgreSQL DB)]
        CRUD --> SQL
        Cache -- Hydrate Cache on Boot --> SQL
    end

    subgraph Disk [Persistent Storage Volume]
        CRUD -- Save Uploads --> Volume[(Uploaded Profile & Unknown Faces)]
    end
```

---

## Database ER Diagram

```mermaid
erDiagram
    users {
        int id PK
        string username
        string password_hash
        string role
        datetime created_at
    }
    departments {
        int id PK
        string name
        string code
    }
    subjects {
        int id PK
        string name
        string code
        int department_id FK
    }
    students {
        int id PK
        string roll_number
        string name
        int department_id FK
        string status
        datetime created_at
    }
    embeddings {
        int id PK
        int student_id FK
        text embedding_vector_str
        string face_image_path
        datetime created_at
    }
    attendance {
        int id PK
        int student_id FK
        date date
        time time
        int subject_id FK
        int faculty_id FK
        string location
        float confidence
        string status
    }
    unknown_faces {
        int id PK
        string image_path
        datetime timestamp
        float confidence
        string status
    }
    audit_logs {
        int id PK
        int user_id FK
        string action
        datetime timestamp
        text details
    }

    departments ||--o{ students : enrolls
    departments ||--o{ subjects : teaches
    students ||--o{ embeddings : possesses
    students ||--o{ attendance : registers
    subjects ||--o{ attendance : during
    users ||--o{ attendance : marks
    users ||--o{ audit_logs : logs
```

---

## Core Features

1. **Neural Face Recognition Pipeline:** Uses OpenCV's official optimized ONNX weights for **YuNet** (face detection) and **SFace** (128-d face embedding matching). No heavy ML compilation required.
2. **Real-Time Streaming:** Captures client webcam frames in a React canvas and streams them at 10 FPS over a WebSocket connection to the backend. Returns bounding boxes and matches in milliseconds.
3. **In-Memory Cache:** Hydrates active student face vectors into memory on server boot to achieve sub-millisecond similarity comparison.
4. **Smart Unknown Face Capture:** Automatically crops unrecognized faces and logs them in the database for admin review. Uses a 5-second cooldown timer to prevent flooding.
5. **Modern Dashboard:** Metric cards for attendance rates, daily presence, and neural matching confidence, backed by Recharts area and bar graphs.
6. **Robust Exporters:** Directly compiles records to CSV, beautiful stylized Excel workbooks, or print-ready PDF tables.
7. **Production Grade DevOps:** Complete containerization using Docker and Docker Compose orchestrations with health checks.

---

## Installation & Setup Guide

### Local Development Setup (Manual)

#### Prerequisites
- Python 3.13 / 3.12
- Node.js v22 & npm

#### 1. Backend Setup
1. Open terminal in the `backend/` directory:
   ```bash
   cd backend
   ```
2. Initialize virtual environment:
   ```bash
   python -m venv venv
   source venv/Scripts/activate  # On Windows: .\venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start development server:
   ```bash
   uvicorn main:app --reload --port 8000
   ```
   *Note: On start, the backend will automatically download YuNet and SFace ONNX models to `backend/models` and bootstrap a local SQLite database `attendance.db` seeded with a default Admin account (`admin` / `admin123`).*

#### 2. Frontend Setup
1. Open terminal in the `frontend/` directory:
   ```bash
   cd frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Start Vite dev server:
   ```bash
   npm run dev -- --port 3000
   ```
4. Access app in browser at: `http://localhost:3000`

---

### Production Deployment (Docker Compose)

The production environment is orchestrated with a PostgreSQL database, FastAPI container, and Nginx container.

1. Ensure Docker and Docker Compose are running.
2. In the root directory `attendance-system/`, run:
   ```bash
   docker-compose up --build -d
   ```
3. Compose creates:
   - Frontend running on port `80` (proxying `/api` internally).
   - Backend running on port `8000`.
   - PostgreSQL listening internally on port `5432`.
4. Uploaded face images are persisted in the root `./backend/uploads` directory.

---

## API Documentation

FastAPI provides an interactive OpenAPI / Swagger UI at `http://localhost:8000/docs`.

### Primary Endpoints Summary

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/login` | Public | Obtains JWT credentials token |
| `GET` | `/api/auth/me` | User | Fetch logged-in account details |
| `GET` | `/api/students` | User | List and search registered students |
| `POST` | `/api/students/register` | Admin | Register student and verify multi-image faces |
| `DELETE` | `/api/students/{id}` | Admin | Delete student and their embeddings |
| `GET` | `/api/attendance` | User | Query check-in logs with custom filters |
| `POST` | `/api/attendance/manual` | User | Mark manual attendance override |
| `GET` | `/api/attendance/export` | User | Export logs format: `csv`, `excel`, `pdf` |
| `GET` | `/api/attendance/analytics/dashboard` | User | Dashboard statistics and graph dataset |
| `GET` | `/api/unknown` | Admin | Review pending unrecognized face captures |
| `WS` | `/api/ws/recognize` | Public | Real-time WebSocket base64 streaming gate |

---

## Troubleshooting Guide

### 1. Web Camera Access Blocked
- **Symptom:** Overlay says "Webcam Feed Inactive" and browser alerts access error.
- **Cause:** Browsers block camera access on non-secure connections.
- **Solution:** Access the application via `localhost` (which is trusted by default) or serve the frontend over `HTTPS`.

### 2. SFace/YuNet ONNX Download Fails
- **Symptom:** Server prints connection timeout errors on boot.
- **Cause:** Network proxy blocks raw GitHub file retrieval.
- **Solution:** Manually download the models from [OpenCV Zoo](https://github.com/opencv/opencv_zoo) and place them under `backend/models/`:
  - `face_detection_yunet_2023mar.onnx`
  - `face_recognition_sface_2021dec.onnx`

---

## Future Enhancements
- **QR Code Backup:** Automatically generate student QR codes as a secondary attendance channel in low-light environments.
- **Spoofing Alert Liveness:** Implement full temporal eye-blink tracking to block static photo spoof attempts.
- **Auto Reporting:** Schedule a daily cron job to compile and email daily presence reports to department faculty.
