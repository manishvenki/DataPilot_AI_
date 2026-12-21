#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo ""
echo " ============================================================"
echo "    MAYA - AI DataPilot  |  Enterprise Platform Launcher"
echo " ============================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed. Please install Node.js 20+."
  exit 1
fi
echo "[OK] Node.js $(node -v) detected"

if [ ! -f "backend/.env" ]; then
  cp .env.example backend/.env
  echo "[WARN] Created backend/.env from .env.example. Add your API keys and MongoDB URI."
else
  echo "[OK] backend/.env found"
fi

if [ ! -d "backend/node_modules" ]; then
  echo "[SETUP] Installing backend dependencies..."
  npm --prefix backend install
fi

if [ ! -d "frontend/node_modules" ]; then
  echo "[SETUP] Installing frontend dependencies..."
  npm --prefix frontend install
fi

if [ ! -f "sample-data/property_registration_assessment.xlsx" ]; then
  echo "[SETUP] Generating sample datasets..."
  npm --prefix backend run seed:samples
fi

cleanup() {
  echo ""
  echo "[STOP] Shutting down MAYA services..."
  kill "${BACK_PID:-}" "${FRONT_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[START] Starting Backend API on http://localhost:5000 ..."
npm --prefix backend run dev &
BACK_PID=$!

echo "[START] Starting Frontend UI on http://localhost:5173 ..."
npm --prefix frontend run dev &
FRONT_PID=$!

sleep 4
echo ""
echo "  Frontend UI : http://localhost:5173"
echo "  Backend API : http://localhost:5000/api/health"
echo "  Press Ctrl+C to stop both services."
echo ""

wait
