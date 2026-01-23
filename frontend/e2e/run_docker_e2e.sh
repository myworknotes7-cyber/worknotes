#!/usr/bin/env bash
set -euo pipefail

PORT="${E2E_PORT:-5173}"
BACKEND_URL="${E2E_BACKEND_URL:-http://backend:8000}"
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

wait-on -l -t 120000 "http-get://frontend:${PORT}" "http-get://${BACKEND_NO_SCHEME}/api/health"

Xvfb :99 -screen 0 1280x1024x24 -nolisten tcp &
XVFB_PID=$!
export DISPLAY=:99

cleanup() {
  if [[ -n "${XVFB_PID:-}" ]] && kill -0 "${XVFB_PID}" 2>/dev/null; then
    kill "${XVFB_PID}" || true
  fi
}
trap cleanup EXIT

npx playwright test "${EXTRA_ARGS[@]}"
