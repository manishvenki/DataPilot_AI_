@echo off
setlocal EnableDelayedExpansion
title MAYA - AI DataPilot Launcher
color 0E

echo.
echo  ============================================================
echo     MAYA - AI DataPilot  ^|  One-Click Enterprise Launcher
echo  ============================================================
echo.

cd /d "%~dp0"

:: 1. Verify Node.js is installed
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo         Please install Node.js 20+ from https://nodejs.org/
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo [OK] Detected Node.js %NODE_VER%

:: 2. Ensure backend\.env exists
if not exist "backend\.env" (
    echo [SETUP] backend\.env not found. Copying from .env.example...
    if exist ".env.example" (
        copy /Y ".env.example" "backend\.env" >nul
        echo [WARN] Created backend\.env. Please fill in GEMINI_API_KEY, GROQ_API_KEY, and MONGODB_URI before using AI/DB features.
    ) else (
        echo [ERROR] .env.example is missing.
        pause
        exit /b 1
    )
) else (
    echo [OK] Found backend\.env configuration
)

:: 3. Install dependencies if missing
if not exist "backend\node_modules" (
    echo [SETUP] Installing backend dependencies...
    pushd backend
    call npm install
    if %errorlevel% neq 0 (
        popd
        echo [ERROR] Backend dependency installation failed.
        pause
        exit /b 1
    )
    popd
) else (
    echo [OK] Backend dependencies ready
)

if not exist "frontend\node_modules" (
    echo [SETUP] Installing frontend dependencies...
    pushd frontend
    call npm install
    if %errorlevel% neq 0 (
        popd
        echo [ERROR] Frontend dependency installation failed.
        pause
        exit /b 1
    )
    popd
) else (
    echo [OK] Frontend dependencies ready
)

:: 4. Generate sample datasets if missing
if not exist "sample-data\property_registration_assessment.xlsx" (
    echo [SETUP] Generating sample assessment datasets...
    pushd backend
    call npm run seed:samples
    popd
) else (
    echo [OK] Sample datasets ready in sample-data\
)

echo.
echo [START] Launching Backend API on http://localhost:5000 ...
start "MAYA Backend API (Port 5000)" cmd /k "cd /d ""%~dp0backend"" && npm run dev"

echo [START] Launching Frontend UI on http://localhost:5173 ...
start "MAYA Frontend UI (Vite)" cmd /k "cd /d ""%~dp0frontend"" && npm run dev"

echo.
echo [WAIT] Waiting for services to initialize...
timeout /t 6 /nobreak >nul

echo [OPEN] Opening MAYA - AI DataPilot in your default browser...
start "" http://localhost:5173

echo.
echo  ============================================================
echo    MAYA - AI DataPilot is starting!
echo    Frontend UI : http://localhost:5173
echo    Backend API : http://localhost:5000/api/health
echo.
echo    Close the two spawned terminal windows to stop servers.
echo  ============================================================
echo.
pause
