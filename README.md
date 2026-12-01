# Elara — AI-Powered Retail CCTV Privacy Protection

Elara integrates:
- **Home**: Editorial product showcase with an interactive persistent 3D retail store scene, before/after anonymization comparison, and privacy-safe retail intelligence overlays.
- **Workflow**: Interactive 3D pipeline architecture visualization across all 6 stages of CCTV ingestion, processing, intelligence, protection, privacy-safe output, and analytics.
- **Project** (Protected by Google Sign-In): Live integration of the unmodified **Privacy-Intelligence-System** (`backend/app`, `backend/pipeline`, `backend/models`, `backend/known_people`, `backend/sample_data`) supporting real-time webcam tracking, CCTV video & snapshot inference (YOLO26 + ByteTrack + YuNet/SFace), executive analytics, staff directory, and SQLite event logs.

## Google Sign-In Setup

1. Create an **OAuth 2.0 Client ID** (Application type: **Web application**) in [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
2. Under **Authorized JavaScript origins**, add:
   - `http://localhost:3000`
   - `http://localhost`
   - `http://127.0.0.1:3000`
3. Copy `.env.example` to `.env` in `Elara/` and set your Client ID (or multiple comma-separated IDs via `GOOGLE_CLIENT_IDS`):
   ```env
   GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
   # GOOGLE_CLIENT_IDS="first-id.apps.googleusercontent.com,second-id.apps.googleusercontent.com"
   ```
4. Restart the Elara backend so it loads `.env`.

## Running Elara

### Option 1: Single PowerShell Launcher
```powershell
.\start_elara.ps1
```

### Option 2: Two Terminals
Terminal 1 (AI Model & FastAPI Backend):
```powershell
cd backend
python -m uvicorn elara_server:app --host 127.0.0.1 --port 8000
```

Terminal 2 (Elara React UI):
```powershell
npm run dev
```

Open **http://localhost:3000** in your browser.
