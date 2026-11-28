# Start both the Elara AI Python Backend and the Vite React Frontend
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Elara FastAPI + YOLO26/YuNet/SFace backend on http://127.0.0.1:8000 ..."
$backend = Start-Process -FilePath "python" -ArgumentList "-m uvicorn elara_server:app --host 127.0.0.1 --port 8000" -WorkingDirectory "$root\backend" -PassThru

Write-Host "Starting Elara Web UI on http://localhost:3000 ..."
try {
    Set-Location $root
    npm run dev
} finally {
    if ($backend -and -not $backend.HasExited) {
        Stop-Process -Id $backend.Id -Force
    }
}
