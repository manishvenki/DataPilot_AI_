<#
.SYNOPSIS
    One-click launcher for MAYA - AI DataPilot (Windows PowerShell)
.DESCRIPTION
    Checks prerequisites, prepares environment config, installs dependencies if needed,
    generates sample datasets, starts the backend and frontend servers, waits for
    health readiness, and opens the application in the default browser.
.EXAMPLE
    .\run.ps1
    .\run.ps1 -NoBrowser
    .\run.ps1 -Test
    .\run.ps1 -Build
#>

param(
    [switch]$NoBrowser,
    [switch]$Build,
    [switch]$Test
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

Write-Host ""
Write-Host " ============================================================" -ForegroundColor DarkYellow
Write-Host "    MAYA - AI DataPilot  |  Enterprise Platform Launcher     " -ForegroundColor Yellow
Write-Host " ============================================================" -ForegroundColor DarkYellow
Write-Host ""

# 1. Verify Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not installed. Install Node.js 20+ from https://nodejs.org/" -ForegroundColor Red
    exit 1
}
$nodeVersion = node -v
Write-Host "[OK] Node.js $nodeVersion detected" -ForegroundColor Green

# 2. Ensure backend/.env exists
$envPath = Join-Path $RootDir "backend\.env"
if (-not (Test-Path $envPath)) {
    Copy-Item (Join-Path $RootDir ".env.example") $envPath
    Write-Host "[WARN] Created backend\.env from .env.example. Add your API keys and MongoDB URI." -ForegroundColor Yellow
} else {
    Write-Host "[OK] backend\.env found" -ForegroundColor Green
}

# 3. Install dependencies if missing
if (-not (Test-Path (Join-Path $RootDir "backend\node_modules"))) {
    Write-Host "[SETUP] Installing backend dependencies..." -ForegroundColor Cyan
    npm --prefix backend install
} else {
    Write-Host "[OK] Backend dependencies installed" -ForegroundColor Green
}

if (-not (Test-Path (Join-Path $RootDir "frontend\node_modules"))) {
    Write-Host "[SETUP] Installing frontend dependencies..." -ForegroundColor Cyan
    npm --prefix frontend install
} else {
    Write-Host "[OK] Frontend dependencies installed" -ForegroundColor Green
}

# 4. Seed sample datasets if missing
$sampleFile = Join-Path $RootDir "sample-data\property_registration_assessment.xlsx"
if (-not (Test-Path $sampleFile)) {
    Write-Host "[SETUP] Generating sample datasets..." -ForegroundColor Cyan
    npm --prefix backend run seed:samples
} else {
    Write-Host "[OK] Sample datasets ready" -ForegroundColor Green
}

# Optional Build
if ($Build) {
    Write-Host "[BUILD] Building backend and frontend..." -ForegroundColor Cyan
    npm run build
    Write-Host "[OK] Production build complete." -ForegroundColor Green
    if (-not $Test) { exit 0 }
}

# Optional Test
if ($Test) {
    Write-Host "[TEST] Running automated test suites..." -ForegroundColor Cyan
    npm run test
    exit $LASTEXITCODE
}

# 5. Start Backend & Frontend in dedicated PowerShell windows
Write-Host ""
Write-Host "[START] Starting Backend API on http://localhost:5000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$RootDir\backend'; `$Host.UI.RawUI.WindowTitle = 'MAYA Backend API (5000)'; npm run dev"

Write-Host "[START] Starting Frontend UI on http://localhost:5173 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$RootDir\frontend'; `$Host.UI.RawUI.WindowTitle = 'MAYA Frontend UI (5173)'; npm run dev"

# 6. Wait for Backend Health Check
Write-Host "[WAIT] Checking backend readiness..." -ForegroundColor Yellow
$ready = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    try {
        $health = Invoke-RestMethod -Uri "http://localhost:5000/api/health" -TimeoutSec 2
        if ($health.status -eq "ok") {
            Write-Host "[OK] Backend API healthy (DB: $($health.database))" -ForegroundColor Green
            $ready = $true
            break
        }
    } catch { }
}

if (-not $ready) {
    Write-Host "[WARN] Backend is still starting up. Check the Backend terminal window if needed." -ForegroundColor Yellow
}

if (-not $NoBrowser) {
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:5173"
}

Write-Host ""
Write-Host "  Frontend UI : http://localhost:5173" -ForegroundColor White
Write-Host "  Backend API : http://localhost:5000/api/health" -ForegroundColor White
Write-Host "  Sample Data : $RootDir\sample-data" -ForegroundColor Gray
Write-Host ""
Write-Host "Close the spawned Backend and Frontend terminal windows to stop MAYA." -ForegroundColor DarkGray
Write-Host ""
