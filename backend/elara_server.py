"""
elara_server.py
===============
Thin FastAPI integration server for Elara.
Mounts the unmodified Privacy-Intelligence-System backend (`app/*`) and runs
the unmodified computer vision pipeline (`pipeline/*`, `models/*`, `known_people/*`)
while exposing live inference, video streaming, staff directory, and event endpoints
for the Elara web frontend.
"""

import asyncio
import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
import csv
import hashlib
import hmac
import io
import json
import os
import secrets
import sqlite3
import sys
import threading
import time
import uuid
from typing import Dict, List, Optional

import cv2
import numpy as np
import torch
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)
os.chdir(BASE_DIR)
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
PIPELINE_DIR = os.path.join(BASE_DIR, "pipeline")
if PIPELINE_DIR not in sys.path:
    sys.path.insert(0, PIPELINE_DIR)


def _load_dotenv_file(path: str) -> None:
    """Load key=value pairs from an optional .env file into os.environ if unset."""
    if not os.path.exists(path):
        return
    try:
        with open(path, "r", encoding="utf-8") as f:
            for raw_line in f:
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = val
    except Exception:
        pass


_load_dotenv_file(os.path.join(PROJECT_ROOT, ".env"))
_load_dotenv_file(os.path.join(BASE_DIR, ".env"))


def _get_google_client_ids() -> List[str]:
    """Return all configured Google OAuth Client IDs (comma-separated, deduplicated)."""
    raw_sources = [
        os.environ.get("GOOGLE_CLIENT_IDS", ""),
        os.environ.get("GOOGLE_CLIENT_ID", ""),
        os.environ.get("VITE_GOOGLE_CLIENT_ID", ""),
    ]
    seen: set[str] = set()
    result: List[str] = []
    for src in raw_sources:
        for part in src.split(","):
            cid = part.strip().strip('"').strip("'")
            if cid and cid not in seen:
                seen.add(cid)
                result.append(cid)
    return result


def _get_google_client_id() -> str:
    ids = _get_google_client_ids()
    return ids[0] if ids else ""


def _get_session_secret() -> bytes:
    env_secret = os.environ.get("ELARA_SESSION_SECRET", "").strip()
    if env_secret:
        return env_secret.encode("utf-8")
    secret_file = os.path.join(BASE_DIR, ".session_secret")
    if os.path.exists(secret_file):
        with open(secret_file, "r", encoding="utf-8") as f:
            stored = f.read().strip()
            if stored:
                return stored.encode("utf-8")
    generated = secrets.token_urlsafe(48)
    with open(secret_file, "w", encoding="utf-8") as f:
        f.write(generated)
    return generated.encode("utf-8")


SESSION_SECRET = _get_session_secret()
SESSION_COOKIE_NAME = "elara_session"
SESSION_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days

from ultralytics import YOLO  # noqa: E402
from app.main import app as core_app  # noqa: E402
from app.anomaly import detect_anomaly  # noqa: E402
from app.crowding import check_crowding  # noqa: E402
from app.kpi import generate_kpis  # noqa: E402
from app.pos import get_pos_metrics  # noqa: E402
from pipeline.face_recognizer import FaceIdentifier  # noqa: E402
from pipeline.person_classifier import PersonClassifier, ROLE_STYLES  # noqa: E402

DB_PATH = os.path.join(BASE_DIR, "store.db")
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _ensure_events_schema() -> None:
    """Ensure SQLite events table includes the optional `role` column used by the pipeline."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_type TEXT,
            person_id TEXT,
            zone TEXT,
            role TEXT DEFAULT 'customer',
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    cursor.execute("PRAGMA table_info(events)")
    columns = {row[1] for row in cursor.fetchall()}
    if "role" not in columns:
        cursor.execute("ALTER TABLE events ADD COLUMN role TEXT DEFAULT 'customer'")
    conn.commit()
    conn.close()


_ensure_events_schema()


def log_event_to_db(event_type: str, person_id: str, role: str = "customer", zone: str = "store") -> None:
    """Persist a detection event into store.db using the same schema as the model pipeline."""
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO events (event_type, person_id, zone, role, timestamp) "
            "VALUES (?, ?, ?, ?, datetime('now'))",
            (event_type, person_id, zone, role),
        )
        conn.commit()
        conn.close()
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Pre-warmed AI Pipeline State (Thread-Safe)
# ---------------------------------------------------------------------------
_model_lock = threading.Lock()
_tracker_lock = threading.Lock()
_face_id_lock = threading.Lock()
_blur_det_lock = threading.Lock()
_yolo_models: Dict[str, YOLO] = {}
_active_tracker_session: Dict[str, str] = {}
_face_identifier: Optional[FaceIdentifier] = None
_blur_face_detector = None
_INFER_DEVICE = 0 if torch.cuda.is_available() else "cpu"
_INFER_HALF = bool(torch.cuda.is_available())
_WEBCAM_IMGSZ = 320
_STREAM_IMGSZ = 416
_MAX_STREAM_WIDTH = 720

# Non-blocking background face recognition worker for live streams
_face_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="elara-face")
_inflight_face_lock = threading.Lock()
_inflight_face_keys: set[tuple[str, int]] = set()


def _get_blur_detector():
    global _blur_face_detector
    with _blur_det_lock:
        if _blur_face_detector is None:
            _blur_face_detector = cv2.FaceDetectorYN.create(
                os.path.join(BASE_DIR, "models", "face_detection_yunet_2023mar.onnx"),
                "",
                (320, 320),
                score_threshold=0.45,
            )
        return _blur_face_detector


def _locate_customer_face_box(frame: np.ndarray, x1: int, y1: int, x2: int, y2: int) -> List[int]:
    """Locate the face box inside a customer crop via YuNet, falling back to upper-head region."""
    bw = x2 - x1
    bh = y2 - y1
    if bw >= 32 and bh >= 40:
        head_h = max(32, int(bh * 0.62))
        head_crop = frame[y1 : min(y2, y1 + head_h), x1:x2]
        if head_crop.size > 0:
            ch, cw = head_crop.shape[:2]
            det = _get_blur_detector()
            with _blur_det_lock:
                det.setInputSize((cw, ch))
                _, faces = det.detect(head_crop)
            if faces is not None and len(faces) > 0:
                best = max(faces, key=lambda f: f[2] * f[3])
                fx, fy, fw_f, fh_f = float(best[0]), float(best[1]), float(best[2]), float(best[3])
                pad_x = int(fw_f * 0.24)
                pad_y = int(fh_f * 0.26)
                bx1 = max(x1, x1 + int(fx) - pad_x)
                by1 = max(y1, y1 + int(fy) - pad_y)
                bx2 = min(x2, x1 + int(fx + fw_f) + pad_x)
                by2 = min(y2, y1 + int(fy + fh_f) + pad_y)
                if (bx2 - bx1) >= 12 and (by2 - by1) >= 12:
                    return [bx1, by1, bx2, by2]

    # Anatomical upper-head fallback for side/back profiles or distant shoppers
    head_ratio = 0.52 if bh < bw * 1.35 else 0.34
    bx1 = x1 + int(bw * 0.18)
    bx2 = x2 - int(bw * 0.18)
    by1 = y1 + int(bh * 0.02)
    by2 = min(y2, y1 + max(16, int(bh * head_ratio)))
    return [bx1, by1, max(bx1 + 12, bx2), max(by1 + 12, by2)]


def _blur_face_region(frame: np.ndarray, face_box: List[int]) -> None:
    """Apply irreversible pixelation + Gaussian blur inside an elliptical mask over a customer's face."""
    bx1, by1, bx2, by2 = face_box
    fh, fw = frame.shape[:2]
    bx1 = max(0, bx1)
    by1 = max(0, by1)
    bx2 = min(fw, bx2)
    by2 = min(fh, by2)
    rw, rh = bx2 - bx1, by2 - by1
    if rw < 6 or rh < 6:
        return

    roi = frame[by1:by2, bx1:bx2]
    # Downscale mosaic + strong Gaussian blur ensures face cannot be reconstructed
    small = cv2.resize(roi, (max(4, rw // 10), max(4, rh // 10)), interpolation=cv2.INTER_LINEAR)
    mosaic = cv2.resize(small, (rw, rh), interpolation=cv2.INTER_NEAREST)
    ksize = max(15, (min(rw, rh) // 2) | 1)
    blurred = cv2.GaussianBlur(mosaic, (ksize, ksize), 0)

    mask = np.zeros((rh, rw), dtype=np.uint8)
    cv2.ellipse(mask, (rw // 2, rh // 2), (max(2, rw // 2), max(2, rh // 2)), 0, 0, 360, 255, -1)
    roi[mask > 0] = blurred[mask > 0]


def _resize_for_stream(frame: np.ndarray, max_width: int = _MAX_STREAM_WIDTH) -> np.ndarray:
    h, w = frame.shape[:2]
    if w <= max_width:
        return frame
    scale = max_width / float(w)
    return cv2.resize(frame, (max_width, max(1, int(h * scale))), interpolation=cv2.INTER_AREA)


def _reset_yolo_tracker(model: YOLO) -> None:
    """Clear Ultralytics ByteTrack Kalman state so sessions never inherit stale tracks."""
    predictor = getattr(model, "predictor", None)
    trackers = getattr(predictor, "trackers", None) if predictor is not None else None
    if trackers:
        for tr in trackers:
            if hasattr(tr, "reset"):
                tr.reset()


def get_ai_components(model_name: str = "yolo26n.pt"):
    global _face_identifier
    safe_name = os.path.basename(model_name)
    if safe_name not in ("yolo26n.pt", "yolo26s.pt"):
        safe_name = "yolo26n.pt"

    with _model_lock:
        if safe_name not in _yolo_models:
            _yolo_models[safe_name] = YOLO(safe_name)
        if _face_identifier is None:
            _face_identifier = FaceIdentifier(
                yunet_model=os.path.join(BASE_DIR, "models", "face_detection_yunet_2023mar.onnx"),
                sface_model=os.path.join(BASE_DIR, "models", "face_recognition_sface_2021dec.onnx"),
                known_dir=os.path.join(BASE_DIR, "known_people"),
            )
        return _yolo_models[safe_name], _face_identifier


def _warmup_ai_components() -> None:
    """Pre-load default YOLO26 + YuNet/SFace weights and run one dummy inference pass."""
    try:
        model, _ = get_ai_components("yolo26n.pt")
        _get_blur_detector()
        dummy = np.zeros((360, 640, 3), dtype=np.uint8)
        for sz in (_WEBCAM_IMGSZ, _STREAM_IMGSZ):
            predict_kwargs = {
                "classes": [0],
                "conf": 0.35,
                "imgsz": sz,
                "device": _INFER_DEVICE,
                "verbose": False,
            }
            if _INFER_HALF:
                predict_kwargs["half"] = True
            model.predict(dummy, **predict_kwargs)
    except Exception:
        pass


class PipelineSession:
    def __init__(self, session_id: str):
        self.session_id = session_id
        self.classifier = PersonClassifier()
        self.logged_identities: set[str] = set()
        self.frame_idx = 0
        self.lock = threading.Lock()

    def reset(self) -> None:
        with self.lock:
            self.classifier = PersonClassifier()
            self.logged_identities.clear()
            self.frame_idx = 0
        with _tracker_lock:
            for mname, active_sid in list(_active_tracker_session.items()):
                if active_sid == self.session_id and mname in _yolo_models:
                    _reset_yolo_tracker(_yolo_models[mname])
                    _active_tracker_session.pop(mname, None)


_sessions: Dict[str, PipelineSession] = {}
_sessions_lock = threading.Lock()


def get_session(session_id: str) -> PipelineSession:
    with _sessions_lock:
        if session_id not in _sessions:
            _sessions[session_id] = PipelineSession(session_id)
        return _sessions[session_id]


# Active MJPEG stream state
_stream_flags: Dict[str, bool] = {}
_stream_telemetry: Dict[str, dict] = {}


def _submit_async_face_check(
    face_id: FaceIdentifier,
    session: PipelineSession,
    tid: int,
    person_crop: np.ndarray,
    log_events: bool,
) -> None:
    """Run YuNet+SFace off the video/YOLO hot path using at most one pending check per track."""
    key = (session.session_id, tid)
    with _inflight_face_lock:
        if key in _inflight_face_keys:
            return
        _inflight_face_keys.add(key)

    crop_copy = np.ascontiguousarray(person_crop)

    def _worker() -> None:
        try:
            with _face_id_lock:
                name, pid, fconf = face_id.recognize_face_in_crop(crop_copy, track_id=tid)
            if name is not None and fconf >= 70.0:
                with session.lock:
                    person = session.classifier.update(
                        track_id=tid,
                        face_name=name,
                        face_id=pid,
                        face_confidence=float(fconf),
                    )
                    if log_events and person.is_worker and person.face_name:
                        log_key = f"{tid}_{person.face_name}"
                        if log_key not in session.logged_identities:
                            session.logged_identities.add(log_key)
                            log_event_to_db(
                                "entry",
                                f"{person.face_name} ({person.face_id}) [{person.category}]",
                                role=person.category.lower(),
                            )
        finally:
            with _inflight_face_lock:
                _inflight_face_keys.discard(key)

    _face_executor.submit(_worker)


def _process_frame_with_model(
    frame: np.ndarray,
    model: YOLO,
    face_id: FaceIdentifier,
    session: PipelineSession,
    conf: float,
    frame_idx: int,
    hud_prefix: str = "Elara Live Vision",
    log_events: bool = True,
    check_face_every_frame: bool = False,
    draw_frame: bool = True,
    imgsz: int = _STREAM_IMGSZ,
    model_key: str = "yolo26n.pt",
):
    """Run exact YOLO + ByteTrack + YuNet/SFace FaceIdentifier + PersonClassifier pipeline."""
    t0 = time.perf_counter()

    track_kwargs = {
        "persist": True,
        "tracker": "bytetrack.yaml",
        "classes": [0],
        "conf": conf,
        "imgsz": imgsz,
        "device": _INFER_DEVICE,
        "verbose": False,
    }
    if _INFER_HALF:
        track_kwargs["half"] = True

    with _tracker_lock:
        if _active_tracker_session.get(model_key) != session.session_id:
            _reset_yolo_tracker(model)
            _active_tracker_session[model_key] = session.session_id
        results = model.track(frame, **track_kwargs)

    active_people = 0
    detected_staff = []
    detections = []
    fh, fw = frame.shape[:2]

    pending_draw = []

    with session.lock:
        boxes_obj = results[0].boxes if results and len(results) > 0 else None
        if boxes_obj is not None and len(boxes_obj) > 0:
            boxes = boxes_obj.xyxy.cpu().numpy().astype(int)
            confs = boxes_obj.conf.cpu().numpy()
            if boxes_obj.id is not None:
                track_ids = boxes_obj.id.cpu().numpy().astype(int)
            else:
                # Fallback ephemeral IDs on rare frames before ByteTrack confirms track ID
                track_ids = np.array([-(i + 1) for i in range(len(boxes))], dtype=int)

            for box, tid_raw, c in zip(boxes, track_ids, confs):
                tid = int(tid_raw)
                active_people += 1
                x1, y1 = max(0, int(box[0])), max(0, int(box[1]))
                x2, y2 = min(fw, int(box[2])), min(fh, int(box[3]))

                face_name = face_id_str = None
                face_conf = 0.0

                existing = session.classifier.get(tid)
                already_known = existing is not None and existing.face_name is not None
                # Sync check on first sighting (existing is None) or snapshot mode so employees stay unblurred
                # and customers are blurred immediately from frame 1 without exposing their face.
                run_sync = check_face_every_frame or (existing is None)
                should_check = (
                    run_sync
                    or (not already_known and (existing.frames_seen <= 8 or frame_idx % 2 == 0))
                    or (already_known and frame_idx % 30 == 0)
                )

                if should_check and (x2 - x1) >= 28 and (y2 - y1) >= 40:
                    person_crop = frame[y1:y2, x1:x2]
                    if run_sync:
                        with _face_id_lock:
                            name, pid, fconf = face_id.recognize_face_in_crop(person_crop, track_id=tid)
                        if name is not None and fconf >= 70.0:
                            face_name = name
                            face_id_str = pid
                            face_conf = float(fconf)
                    else:
                        _submit_async_face_check(face_id, session, tid, person_crop, log_events)

                person = session.classifier.update(
                    track_id=tid,
                    face_name=face_name,
                    face_id=face_id_str,
                    face_confidence=face_conf,
                )

                colour = person.box_color
                color_hex = f"#{colour[2]:02x}{colour[1]:02x}{colour[0]:02x}"
                label = person.display_label

                # Only customers get their face blurred; registered staff (Visionary/Hacker/Hustler/Worker) stay visible
                customer_face_box = None if person.is_worker else _locate_customer_face_box(frame, x1, y1, x2, y2)

                if draw_frame:
                    pending_draw.append((person, x1, y1, x2, y2, colour, label, customer_face_box))

                detections.append(
                    {
                        "track_id": tid,
                        "label": label,
                        "role": person.role,
                        "category": person.category,
                        "is_worker": person.is_worker,
                        "color_hex": color_hex,
                        "badge_text": person.badge_text,
                        "confidence": round(float(c), 3),
                        "face_name": person.face_name,
                        "face_id": person.face_id,
                        "face_confidence": round(float(person.face_confidence), 1),
                        "box": [x1, y1, x2, y2],
                        "face_box": customer_face_box,
                    }
                )

                if person.is_worker and person.face_name:
                    detected_staff.append(
                        {
                            "name": person.face_name,
                            "id": person.face_id,
                            "category": person.category,
                            "conf": round(float(person.face_confidence), 1),
                            "emoji": person.emoji,
                        }
                    )
                    if log_events:
                        log_key = f"{tid}_{person.face_name}"
                        if log_key not in session.logged_identities:
                            session.logged_identities.add(log_key)
                            log_event_to_db(
                                "entry",
                                f"{person.face_name} ({person.face_id}) [{person.category}]",
                                role=person.category.lower(),
                            )
                elif tid > 0 and person.frames_seen >= 6 and log_events:
                    log_key = f"{tid}_customer"
                    if log_key not in session.logged_identities:
                        session.logged_identities.add(log_key)
                        log_event_to_db("entry", f"Customer #{tid}", role="customer")

        counts = session.classifier.active_counts()

    if draw_frame:
        # Apply customer face blur first (after all raw crops have been read), then draw boxes/labels
        for _person, _x1, _y1, _x2, _y2, _colour, _label, face_box in pending_draw:
            if face_box is not None:
                _blur_face_region(frame, face_box)
        for _person, x1, y1, x2, y2, colour, label, _face_box in pending_draw:
            cv2.rectangle(frame, (x1, y1), (x2, y2), colour, 2)
            (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)
            cv2.rectangle(frame, (x1, max(0, y1 - th - 12)), (x1 + tw + 10, y1), colour, -1)
            cv2.putText(
                frame,
                label,
                (x1 + 5, max(th + 4, y1 - 6)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.55,
                (0, 0, 0),
                2,
            )

        cv2.rectangle(frame, (0, 0), (fw, 46), (15, 15, 25), -1)
        hud_text = (
            f"{hud_prefix}  |  People: {active_people}  |  "
            f"Staff: {len(detected_staff)}  |  Frame: #{frame_idx}"
        )
        cv2.putText(frame, hud_text, (15, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (230, 230, 255), 2)

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    return frame, {
        "frame_w": fw,
        "frame_h": fh,
        "active_people": active_people,
        "detected_staff": detected_staff,
        "detections": detections,
        "counts": counts,
        "frame_idx": frame_idx,
        "inference_ms": elapsed_ms,
    }


# ---------------------------------------------------------------------------
# FastAPI App
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(_app: FastAPI):
    threading.Thread(target=_warmup_ai_components, daemon=True).start()
    yield


app = FastAPI(
    title="Elara — Privacy Intelligence System API",
    description="Unified API integrating the Elara UI with the unmodified Privacy-Intelligence-System model and SQLite store.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Google Sign-In & Signed Session Cookie Helpers
# ---------------------------------------------------------------------------
class GoogleAuthRequest(BaseModel):
    credential: str


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    padding = "=" * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode(text + padding)


def _sign_session(payload: dict) -> str:
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    body = _b64url_encode(raw)
    sig = hmac.new(SESSION_SECRET, body.encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64url_encode(sig)}"


def _verify_session(token: Optional[str]) -> Optional[dict]:
    if not token or "." not in token:
        return None
    try:
        body, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(SESSION_SECRET, body.encode("ascii"), hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(body).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def get_current_user(request: Request) -> Optional[dict]:
    return _verify_session(request.cookies.get(SESSION_COOKIE_NAME))


def require_auth(request: Request) -> dict:
    user = get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Google authentication required")
    return user


@app.get("/api/auth/config")
def auth_config():
    client_ids = _get_google_client_ids()
    return {
        "google_client_id": client_ids[0] if client_ids else "",
        "google_client_ids": client_ids,
        "configured": bool(client_ids),
    }


@app.get("/api/auth/me")
def auth_me(request: Request):
    user = get_current_user(request)
    if not user:
        return {"authenticated": False, "user": None}
    return {
        "authenticated": True,
        "user": {
            "sub": user.get("sub"),
            "email": user.get("email"),
            "name": user.get("name"),
            "picture": user.get("picture"),
        },
    }


@app.post("/api/auth/google")
def auth_google(body: GoogleAuthRequest):
    allowed_ids = _get_google_client_ids()
    if not allowed_ids:
        raise HTTPException(
            status_code=503,
            detail="GOOGLE_CLIENT_ID / GOOGLE_CLIENT_IDS is not configured on the Elara backend.",
        )

    try:
        target_aud = allowed_ids[0] if len(allowed_ids) == 1 else None
        idinfo = google_id_token.verify_oauth2_token(
            body.credential,
            google_requests.Request(),
            target_aud,
        )
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid Google credential: {exc}") from exc

    if len(allowed_ids) > 1 and idinfo.get("aud") not in allowed_ids:
        raise HTTPException(status_code=401, detail="Google token audience is not authorized")
    if idinfo.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(status_code=401, detail="Invalid Google token issuer")
    if not idinfo.get("email_verified"):
        raise HTTPException(status_code=401, detail="Google account email is not verified")

    user = {
        "sub": idinfo["sub"],
        "email": idinfo["email"],
        "name": idinfo.get("name") or idinfo["email"],
        "picture": idinfo.get("picture") or "",
    }
    session_token = _sign_session({**user, "exp": int(time.time()) + SESSION_TTL_SECONDS})

    response = JSONResponse({"authenticated": True, "user": user})
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        samesite="lax",
        max_age=SESSION_TTL_SECONDS,
        path="/",
    )
    return response


@app.post("/api/auth/logout")
def auth_logout():
    response = JSONResponse({"authenticated": False, "user": None})
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return response


@app.get("/api/elara/status")
def elara_status(_user: dict = Depends(require_auth)):
    known_dir = os.path.join(BASE_DIR, "known_people")
    known_files = (
        [f for f in os.listdir(known_dir) if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))]
        if os.path.exists(known_dir)
        else []
    )
    sample_dir = os.path.join(BASE_DIR, "sample_data")
    sample_videos = (
        [f for f in os.listdir(sample_dir) if f.lower().endswith((".mp4", ".mov", ".avi", ".mkv"))]
        if os.path.exists(sample_dir)
        else []
    )
    return {
        "status": "online",
        "product": "Elara",
        "loaded_models": list(_yolo_models.keys()),
        "available_models": ["yolo26n.pt", "yolo26s.pt"],
        "known_staff_count": len(known_files),
        "sample_videos": sample_videos,
        "face_engine_ready": _face_identifier is not None,
    }


@app.get("/api/elara/dashboard-metrics")
def dashboard_metrics(_user: dict = Depends(require_auth)):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM events")
    total_events = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM events WHERE event_type='entry'")
    entries = cursor.fetchone()[0]
    cursor.execute("SELECT COUNT(*) FROM events WHERE event_type='exit'")
    exits = cursor.fetchone()[0]

    cursor.execute("SELECT timestamp, event_type FROM events ORDER BY id DESC LIMIT 50")
    raw_timeline = cursor.fetchall()
    conn.close()

    active_visitors = max(0, entries - exits)

    try:
        crowding = check_crowding()
    except Exception:
        crowding = {"current_people": active_visitors, "crowding_alert": active_visitors > 15}

    try:
        anomaly = detect_anomaly()
    except Exception:
        anomaly = {"anomaly": False, "reason": "Normal activity"}

    try:
        kpis = generate_kpis()
    except Exception:
        kpis = {}

    try:
        pos = get_pos_metrics()
    except Exception:
        pos = {"transactions": 0, "revenue": 0, "avg_basket_value": 0}

    # Aggregate timeline buckets for charts
    buckets: Dict[str, Dict[str, int]] = {}
    for ts, etype in reversed(raw_timeline):
        label = str(ts)[11:16] if ts and len(str(ts)) >= 16 else str(ts or "now")
        if label not in buckets:
            buckets[label] = {"time": label, "entry": 0, "exit": 0, "other": 0}
        if etype == "entry":
            buckets[label]["entry"] += 1
        elif etype == "exit":
            buckets[label]["exit"] += 1
        else:
            buckets[label]["other"] += 1

    return {
        "source": "FastAPI + SQLite",
        "backend_online": True,
        "total_events": total_events,
        "entries": entries,
        "exits": exits,
        "visitors": crowding.get("current_people", active_visitors),
        "crowding_alert": crowding.get("crowding_alert", False),
        "anomaly": anomaly.get("anomaly", False),
        "anomaly_reason": anomaly.get("reason", "Normal activity"),
        "funnel": {
            "entered": entries,
            "active": active_visitors,
            "exited": exits,
        },
        "kpis": kpis,
        "pos": pos,
        "timeline": list(buckets.values()),
    }


@app.get("/api/elara/staff")
def get_staff_directory(_user: dict = Depends(require_auth)):
    config_path = os.path.join(BASE_DIR, "models", "workers_config.json")
    known_dir = os.path.join(BASE_DIR, "known_people")
    descriptions = {
        "Lakshana": "Technical Operations & Store Systems",
        "Tejas": "Store Manager & Strategy Lead",
        "Shirley": "Sales, Customer Engagement & POS Lead",
        "Mehaa": "Inventory & Technical Support",
        "Rithika": "Beauty Advisor & Sales Specialist",
    }

    workers_cfg = {}
    if os.path.exists(config_path):
        with open(config_path, "r", encoding="utf-8") as f:
            workers_cfg = json.load(f)

    files_by_name: Dict[str, str] = {}
    if os.path.exists(known_dir):
        for fname in os.listdir(known_dir):
            if fname.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                stem = os.path.splitext(fname)[0]
                name_part = stem.split("_", 1)[0].strip().capitalize()
                files_by_name[name_part.lower()] = fname

    staff_list = []
    for name, meta in workers_cfg.items():
        role = meta.get("category", "Worker")
        emp_id = meta.get("id", "EMP-000")
        style = ROLE_STYLES.get(role, ROLE_STYLES["Worker"])
        bgr = style["color"]
        hex_color = f"#{bgr[2]:02x}{bgr[1]:02x}{bgr[0]:02x}"
        photo_file = files_by_name.get(name.lower())
        staff_list.append(
            {
                "name": name,
                "id": emp_id,
                "role": role,
                "emoji": style["emoji"],
                "color": hex_color,
                "description": descriptions.get(name, "Registered Store Personnel"),
                "photo_url": f"/api/elara/staff/photo/{photo_file}" if photo_file else None,
            }
        )

    return {"staff": staff_list}


@app.get("/api/elara/staff/photo/{filename}")
def get_staff_photo(filename: str, _user: dict = Depends(require_auth)):
    safe_name = os.path.basename(filename)
    path = os.path.join(BASE_DIR, "known_people", safe_name)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Staff photo not found")
    return FileResponse(path)


@app.get("/api/elara/events")
def get_events(
    event_type: str = Query("All Events"),
    role: str = Query("All Roles"),
    limit: int = Query(200, ge=1, le=1000),
    _user: dict = Depends(require_auth),
):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    query = "SELECT id, event_type, person_id, zone, role, timestamp FROM events"
    conditions = []
    params: List[object] = []

    if event_type and event_type != "All Events":
        conditions.append("event_type = ?")
        params.append(event_type)
    if role and role != "All Roles":
        conditions.append("role = ?")
        params.append(role)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY id DESC LIMIT ?"
    params.append(limit)

    rows = [dict(r) for r in cursor.execute(query, params).fetchall()]
    conn.close()
    return {"events": rows}


@app.get("/api/elara/events/csv")
def export_events_csv(
    event_type: str = Query("All Events"),
    role: str = Query("All Roles"),
    _user: dict = Depends(require_auth),
):
    data = get_events(event_type=event_type, role=role, limit=1000)["events"]
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=["id", "event_type", "person_id", "zone", "role", "timestamp"])
    writer.writeheader()
    for row in data:
        writer.writerow(row)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="elara_store_events.csv"'},
    )


@app.post("/api/elara/reset-session")
def reset_session(session_id: str = Form("webcam"), _user: dict = Depends(require_auth)):
    session = get_session(session_id)
    session.reset()
    return {"status": "reset", "session_id": session_id}


@app.post("/api/elara/infer-frame")
def infer_frame(
    file: UploadFile = File(...),
    session_id: str = Form("webcam"),
    conf: float = Form(0.35),
    model_name: str = Form("yolo26n.pt"),
    frame_idx: int = Form(1),
    log_events: bool = Form(True),
    single_image: bool = Form(False),
    _user: dict = Depends(require_auth),
):
    raw_bytes = file.file.read()
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is None:
        raise HTTPException(status_code=400, detail="Could not decode image frame")

    if not single_image:
        frame = _resize_for_stream(frame)

    model, face_id = get_ai_components(model_name)
    session = get_session(session_id)
    if single_image:
        session.reset()

    annotated, telemetry = _process_frame_with_model(
        frame=frame,
        model=model,
        face_id=face_id,
        session=session,
        conf=float(conf),
        frame_idx=int(frame_idx),
        hud_prefix="Elara Snapshot" if single_image else "Elara Live Vision",
        log_events=bool(log_events),
        check_face_every_frame=bool(single_image),
        draw_frame=True,
        imgsz=640 if single_image else _STREAM_IMGSZ,
        model_key=os.path.basename(model_name),
    )

    ok, enc = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
    if not ok:
        raise HTTPException(status_code=500, detail="Failed to encode output frame")

    b64 = base64.b64encode(enc.tobytes()).decode("ascii")
    return {
        "image_base64": f"data:image/jpeg;base64,{b64}",
        **telemetry,
        "model_name": model_name,
    }


def _extract_seq_and_jpeg(raw_bytes: bytes, fallback_seq: int) -> tuple[int, bytes]:
    """Support `[4-byte uint32 LE seq][JPEG]` packets while remaining compatible with raw JPEGs."""
    if raw_bytes[:2] == b"\xff\xd8":
        return fallback_seq, raw_bytes
    if len(raw_bytes) > 6 and raw_bytes[4:6] == b"\xff\xd8":
        return int.from_bytes(raw_bytes[:4], "little"), raw_bytes[4:]
    return fallback_seq, raw_bytes


@app.websocket("/api/elara/ws/webcam")
async def ws_webcam_inference(websocket: WebSocket):
    user = _verify_session(websocket.cookies.get(SESSION_COOKIE_NAME))
    if not user:
        await websocket.close(code=4401)
        return

    await websocket.accept()
    conf = float(websocket.query_params.get("conf", "0.35"))
    model_name = websocket.query_params.get("model_name", "yolo26n.pt")
    session_id = f"ws_{uuid.uuid4().hex[:8]}"
    session = get_session(session_id)
    frame_idx = 0

    def _run_ws_frame(jpg_bytes: bytes, cur_conf: float, cur_model: str, cur_idx: int, seq: int) -> Optional[dict]:
        arr = np.frombuffer(jpg_bytes, dtype=np.uint8)
        frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if frame is None:
            return None
        model, face_id = get_ai_components(cur_model)
        _, telemetry = _process_frame_with_model(
            frame=frame,
            model=model,
            face_id=face_id,
            session=session,
            conf=cur_conf,
            frame_idx=cur_idx,
            hud_prefix="Elara Live Webcam",
            log_events=True,
            check_face_every_frame=False,
            draw_frame=False,
            imgsz=_WEBCAM_IMGSZ,
            model_key=os.path.basename(cur_model),
        )
        telemetry["seq"] = seq
        return telemetry

    latest_slot: Dict[str, Optional[bytes]] = {"bytes": None}
    latest_event = asyncio.Event()
    disconnected = False

    async def _receiver() -> None:
        nonlocal conf, model_name, frame_idx, disconnected
        try:
            while True:
                msg = await websocket.receive()
                if msg.get("type") == "websocket.disconnect":
                    break
                if "text" in msg and msg["text"]:
                    try:
                        cfg = json.loads(msg["text"])
                        if "conf" in cfg:
                            conf = float(cfg["conf"])
                        if "model_name" in cfg:
                            model_name = str(cfg["model_name"])
                        if cfg.get("reset"):
                            session.reset()
                            frame_idx = 0
                    except Exception:
                        pass
                    continue
                raw_bytes = msg.get("bytes")
                if raw_bytes:
                    # Overwrite any older unconsumed frame so the inference loop always gets the newest frame
                    latest_slot["bytes"] = raw_bytes
                    latest_event.set()
        except WebSocketDisconnect:
            pass
        finally:
            disconnected = True
            latest_event.set()

    recv_task = asyncio.create_task(_receiver())

    try:
        while True:
            await latest_event.wait()
            latest_event.clear()
            raw_bytes = latest_slot["bytes"]
            latest_slot["bytes"] = None

            if raw_bytes is None:
                if disconnected:
                    break
                continue

            frame_idx += 1
            seq, jpg_bytes = _extract_seq_and_jpeg(raw_bytes, frame_idx)
            telemetry = await asyncio.to_thread(_run_ws_frame, jpg_bytes, conf, model_name, frame_idx, seq)
            if disconnected:
                break
            if telemetry is not None:
                await websocket.send_json(telemetry)
            if disconnected and latest_slot["bytes"] is None:
                break
    except WebSocketDisconnect:
        pass
    finally:
        recv_task.cancel()
        with _sessions_lock:
            _sessions.pop(session_id, None)


@app.post("/api/elara/video/upload")
async def upload_video(file: UploadFile = File(...), _user: dict = Depends(require_auth)):
    ext = os.path.splitext(file.filename or "video.mp4")[1] or ".mp4"
    video_id = uuid.uuid4().hex[:12]
    save_path = os.path.join(UPLOAD_DIR, f"{video_id}{ext}")
    content = await file.read()
    with open(save_path, "wb") as f:
        f.write(content)

    cap = cv2.VideoCapture(save_path)
    if not cap.isOpened():
        os.remove(save_path)
        raise HTTPException(status_code=400, detail="Unsupported or unreadable video file")
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 25.0)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
    cap.release()

    return {
        "video_id": video_id,
        "filename": file.filename,
        "fps": round(fps, 2),
        "total_frames": total_frames,
        "width": width,
        "height": height,
    }


@app.get("/api/elara/video/stream/{video_id}")
def stream_uploaded_video(
    video_id: str,
    conf: float = Query(0.35),
    model_name: str = Query("yolo26n.pt"),
    loop: bool = Query(True),
    _user: dict = Depends(require_auth),
):
    safe_id = os.path.basename(video_id)
    matches = [f for f in os.listdir(UPLOAD_DIR) if f.startswith(safe_id)]
    if not matches:
        raise HTTPException(status_code=404, detail="Uploaded video not found")
    video_path = os.path.join(UPLOAD_DIR, matches[0])

    model, face_id = get_ai_components(model_name)
    session = get_session(f"video_{safe_id}")
    session.reset()
    _stream_flags[safe_id] = True

    def generate():
        cap = cv2.VideoCapture(video_path)
        src_fps = float(cap.get(cv2.CAP_PROP_FPS) or 25.0)
        if src_fps <= 1.0 or src_fps > 120.0:
            src_fps = 25.0
        frame_idx = 0
        start_wall = time.perf_counter()
        model_key = os.path.basename(model_name)
        try:
            while cap.isOpened() and _stream_flags.get(safe_id, False):
                # Keep real-time playback pace: skip outdated frames if behind wall clock
                elapsed = time.perf_counter() - start_wall
                expected_idx = int(elapsed * src_fps) + 1
                skipped = 0
                while frame_idx + 1 < expected_idx and skipped < 4:
                    if not cap.grab():
                        break
                    frame_idx += 1
                    skipped += 1

                ret, frame = cap.read()
                if not ret or frame is None:
                    if loop:
                        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                        frame_idx = 0
                        start_wall = time.perf_counter()
                        continue
                    break
                frame_idx += 1
                frame = _resize_for_stream(frame)
                annotated, telemetry = _process_frame_with_model(
                    frame=frame,
                    model=model,
                    face_id=face_id,
                    session=session,
                    conf=float(conf),
                    frame_idx=frame_idx,
                    hud_prefix="Elara CCTV Stream",
                    log_events=True,
                    model_key=model_key,
                )
                _stream_telemetry[safe_id] = {**telemetry, "running": True}
                ok, jpg = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 78])
                if ok:
                    yield (
                        b"--frame\r\n"
                        b"Content-Type: image/jpeg\r\n\r\n" + jpg.tobytes() + b"\r\n"
                    )
                # Pace gently only when substantially ahead of real-time video timestamp
                # (avoids Windows 15.6ms timer over-sleeping on tiny sub-frame deltas)
                target_wall = start_wall + (frame_idx / src_fps)
                remaining = target_wall - time.perf_counter()
                if remaining > 0.016:
                    time.sleep(min(remaining - 0.008, 0.04))
        finally:
            cap.release()
            _stream_flags[safe_id] = False
            prev = _stream_telemetry.get(safe_id, {})
            _stream_telemetry[safe_id] = {**prev, "running": False}

    return StreamingResponse(generate(), media_type="multipart/x-mixed-replace; boundary=frame")


@app.get("/api/elara/video/telemetry/{stream_id}")
def get_stream_telemetry(stream_id: str, _user: dict = Depends(require_auth)):
    return _stream_telemetry.get(
        os.path.basename(stream_id),
        {"active_people": 0, "detected_staff": [], "frame_idx": 0, "running": False},
    )


@app.post("/api/elara/video/stop/{stream_id}")
def stop_stream(stream_id: str, _user: dict = Depends(require_auth)):
    safe_id = os.path.basename(stream_id)
    _stream_flags[safe_id] = False
    return {"status": "stopped", "stream_id": safe_id}


@app.get("/api/elara/webcam/stream")
def stream_server_webcam(
    cam_index: int = Query(0),
    conf: float = Query(0.35),
    model_name: str = Query("yolo26n.pt"),
    _user: dict = Depends(require_auth),
):
    stream_id = f"webcam_{cam_index}"
    model, face_id = get_ai_components(model_name)
    session = get_session(stream_id)
    session.reset()
    _stream_flags[stream_id] = True

    def generate():
        if sys.platform == "win32":
            cap = cv2.VideoCapture(int(cam_index), cv2.CAP_DSHOW)
            if not cap.isOpened() or not cap.read()[0]:
                cap.release()
                cap = cv2.VideoCapture(int(cam_index))
        else:
            cap = cv2.VideoCapture(int(cam_index))
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

        # Dedicated capture thread overwrites a 1-slot latest frame so OpenCV buffer never lags
        frame_lock = threading.Lock()
        frame_event = threading.Event()
        latest_state = {"seq": 0, "frame": None, "alive": True}

        def _capture_loop():
            try:
                while cap.isOpened() and _stream_flags.get(stream_id, False):
                    ret, raw = cap.read()
                    if not ret or raw is None:
                        break
                    with frame_lock:
                        latest_state["seq"] += 1
                        latest_state["frame"] = raw
                    frame_event.set()
            finally:
                latest_state["alive"] = False
                frame_event.set()

        cap_thread = threading.Thread(target=_capture_loop, daemon=True)
        cap_thread.start()

        last_seq = 0
        model_key = os.path.basename(model_name)
        try:
            while _stream_flags.get(stream_id, False):
                if not frame_event.wait(timeout=1.0):
                    if not latest_state["alive"]:
                        break
                    continue
                frame_event.clear()
                with frame_lock:
                    cur_seq = latest_state["seq"]
                    raw_frame = latest_state["frame"]
                if raw_frame is None or cur_seq == last_seq:
                    if not latest_state["alive"]:
                        break
                    continue
                last_seq = cur_seq
                frame = _resize_for_stream(raw_frame)
                annotated, telemetry = _process_frame_with_model(
                    frame=frame,
                    model=model,
                    face_id=face_id,
                    session=session,
                    conf=float(conf),
                    frame_idx=cur_seq,
                    hud_prefix="Elara Live Webcam",
                    log_events=True,
                    imgsz=_WEBCAM_IMGSZ,
                    model_key=model_key,
                )
                _stream_telemetry[stream_id] = {**telemetry, "running": True}
                ok, jpg = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 78])
                if ok:
                    yield (
                        b"--frame\r\n"
                        b"Content-Type: image/jpeg\r\n\r\n" + jpg.tobytes() + b"\r\n"
                    )
        finally:
            _stream_flags[stream_id] = False
            cap_thread.join(timeout=1.0)
            cap.release()
            prev = _stream_telemetry.get(stream_id, {})
            _stream_telemetry[stream_id] = {**prev, "running": False}

    return StreamingResponse(generate(), media_type="multipart/x-mixed-replace; boundary=frame")


# Include all unmodified core Privacy-Intelligence-System routes (/metrics, /events, /crowding, etc.)
app.include_router(core_app.router)
