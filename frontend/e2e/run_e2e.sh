#!/usr/bin/env bash
set -euo pipefail

cd /work/frontend

PORT="${E2E_PORT:-5173}"
BASE_URL="${E2E_BASE_URL:-http://127.0.0.1:${PORT}}"
BACKEND_URL="${E2E_BACKEND_URL:-http://127.0.0.1:8000}"
BACKEND_NO_SCHEME="${BACKEND_URL#http://}"
BACKEND_NO_SCHEME="${BACKEND_NO_SCHEME#https://}"

DEV_PID=""
if [[ "${E2E_EXTERNAL_FRONTEND:-0}" != "1" ]]; then
  npm run dev -- --host 0.0.0.0 --port "${PORT}" &
  DEV_PID=$!
fi

wait-on "http-get://${BASE_URL#http://}"
wait-on "http-get://${BACKEND_NO_SCHEME}/api/health"

xvfb-run -a npx playwright test --headed

if [[ -n "${DEV_PID}" ]]; then
  kill "${DEV_PID}" || true
fi
