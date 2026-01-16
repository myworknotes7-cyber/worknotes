#!/usr/bin/env bash
set -euo pipefail
docker compose -f 09_tests/playwright_docker/docker-compose.playwright.yml up --build --abort-on-container-exit --exit-code-from e2e
