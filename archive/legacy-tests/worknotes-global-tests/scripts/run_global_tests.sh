#!/usr/bin/env bash
set -euo pipefail

echo "[1/3] Backend tests"
(cd backend && python -m pytest -q)

echo "[2/3] Frontend typecheck/build"
(cd frontend && npm exec -- tsc --noEmit && npm run build)

echo "[3/3] Frontend e2e"
(cd frontend && npm run test:e2e)

echo "OK"
