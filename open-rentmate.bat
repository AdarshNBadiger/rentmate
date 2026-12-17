@echo off
title RentMate Launcher
cd /d "%~dp0"

echo ==================================================
echo   Starting RentMate (Backend + Frontend)
echo ==================================================

echo [1/3] Starting FastAPI Backend on http://127.0.0.1:8000 ...
start "RentMate Backend (FastAPI)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000"

echo [2/3] Starting React Frontend on http://127.0.0.1:5173 ...
start "RentMate Frontend (React)" cmd /k "cd /d "%~dp0frontend" && npm.cmd run dev -- --host 127.0.0.1 --port 5173"

echo [3/3] Waiting 4 seconds and opening RentMate in your browser...
timeout /t 4 /nobreak >nul
start "" "http://127.0.0.1:5173"
start "" "http://127.0.0.1:8000/docs"

echo.
echo RentMate Website : http://127.0.0.1:5173
echo API Swagger Docs : http://127.0.0.1:8000/docs
echo.
pause
