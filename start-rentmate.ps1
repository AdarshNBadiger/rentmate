# Starts both RentMate FastAPI Backend (port 8000) and React Vite Frontend (port 5173)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting RentMate Backend on http://localhost:8000 ..." -ForegroundColor Cyan
$BackendProc = Start-Process -FilePath "$Root\backend\.venv\Scripts\uvicorn.exe" `
    -ArgumentList "app.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory "$Root\backend" `
    -PassThru

Write-Host "Starting RentMate Frontend on http://localhost:5173 ..." -ForegroundColor Green
$FrontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "--prefix", "$Root\frontend", "run", "dev" `
    -WorkingDirectory "$Root" `
    -PassThru

Write-Host ""
Write-Host "RentMate is running!" -ForegroundColor Yellow
Write-Host "  Frontend : http://localhost:5173"
Write-Host "  Backend  : http://localhost:8000/api/health"
Write-Host "  API Docs : http://localhost:8000/docs"
Write-Host "Press Ctrl+C to stop."

try {
    Wait-Process -Id $BackendProc.Id, $FrontendProc.Id
} finally {
    if (!$BackendProc.HasExited) { Stop-Process -Id $BackendProc.Id -Force }
    if (!$FrontendProc.HasExited) { Stop-Process -Id $FrontendProc.Id -Force }
}
