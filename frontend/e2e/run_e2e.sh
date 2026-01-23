#!/usr/bin/env bash
set -euo pipefail

# Проверка доступности backend
curl -s --fail http://localhost:8000/api/dev/token > /dev/null
if [ $? -ne 0 ]; then
  echo "❌ Backend не доступен на http://localhost:8000"
  echo "Убедись, что он запущен и работает в dev-режиме"
  exit 1
fi

cd /work/frontend

PORT="${E2E_PORT:-5173}"
BASE_URL="${E2E_BASE_URL:-http://127.0.0.1:${PORT}}"
BACKEND_URL="${E2E_BACKEND_URL:-http://127.0.0.1:8000}"
BACKEND_NO_SCHEME="${BACKEND_URL#http://}"
BACKEND_NO_SCHEME="${BACKEND_NO_SCHEME#https://}"

EXTRA_ARGS=()
MODE=""
for arg in "$@"; do
  case "$arg" in
    --smoke)
      MODE="smoke"
      ;;
    --regression)
      MODE="regression"
      ;;
    --perf)
      MODE="perf"
      ;;
    *)
      EXTRA_ARGS+=("$arg")
      ;;
  esac
done

if [[ "${MODE}" == "smoke" ]]; then
  EXTRA_ARGS+=(--project=chromium --grep "@smoke" --grep-invert "@perf")
elif [[ "${MODE}" == "regression" ]]; then
  EXTRA_ARGS+=(--grep-invert "@perf")
elif [[ "${MODE}" == "perf" ]]; then
  EXTRA_ARGS+=(--project=chromium --grep "@perf")
fi

DEV_PID=""
if [[ "${E2E_EXTERNAL_FRONTEND:-0}" != "1" ]]; then
  npm run dev -- --host 0.0.0.0 --port "${PORT}" &
  DEV_PID=$!
fi

wait-on "http-get://${BASE_URL#http://}"
wait-on "http-get://${BACKEND_NO_SCHEME}/api/health"

xvfb-run -a npx playwright test --headed "${EXTRA_ARGS[@]}"

if [[ -n "${DEV_PID}" ]]; then
  kill "${DEV_PID}" || true
fi
