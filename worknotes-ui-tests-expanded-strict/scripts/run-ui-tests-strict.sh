#!/usr/bin/env bash
set -euo pipefail
FRONTEND_URL="${1:-http://localhost:5173}"
export PLAYWRIGHT_BASE_URL="$FRONTEND_URL"
cd frontend
npm run test:e2e
