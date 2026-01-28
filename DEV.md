# Dev entrypoint

Use `run-dev.ps1` from the repo root as the single entrypoint for local dev and tests.

Quick start
- Local backend (venv) + frontend (Vite): `.\run-dev.ps1`
- Docker backend + local frontend: `.\run-dev.ps1 up docker`
- Stop: `.\run-dev.ps1 down` or `.\run-dev.ps1 down docker`
- Seed dev data: `.\run-dev.ps1 seed`
- Full test suite: `.\run-dev.ps1 test`
- E2E only (requires backend + frontend running): `.\run-dev.ps1 test-e2e`
- E2E in Docker (requires backend + frontend running): `.\run-dev.ps1 test-e2e-docker`
- Test Chrome (remote debugging): `.\run-dev.ps1 test-chrome [-ChromePort 9223]`
- Simulate API down/up: `.\run-dev.ps1 api-down` / `.\run-dev.ps1 api-up`

What lives where
- Backend runtime: `backend/worknotes` (scripts in `backend/scripts`)
- Frontend runtime: `frontend/src` (scripts in `frontend/scripts`)
- Backend tests (pytest): `backend/tests`
- Frontend unit tests (Vitest): `frontend/src/**/*.test.tsx`
- Frontend E2E tests (Playwright): `frontend/e2e`, config `frontend/playwright.config.ts`
- Docker compose (api + bot): `docker-compose.yml`
- Utilities: `scripts/api-up.ps1`, `scripts/api-down.ps1`, `scripts/start-test-chrome.ps1`

Notes
- Local backend expects a venv at `backend/.venv` with deps from `backend/requirements-dev.txt`.
- Backend startup applies Alembic migrations automatically; for manual runs use `alembic upgrade head`.
- Frontend script runs `npm ci` if `frontend/node_modules` is missing.
- `run-dev.ps1 test-e2e` uses `--workers=1` to avoid SQLite lock errors; use `npm run test:e2e -- --workers=N` to override.
- `run-dev.ps1 test-e2e` auto-starts backend and frontend on free ports (backend: 8001-8099, frontend: 5174-5199) for isolation.
- Legacy bundles moved to `archive/legacy-tests` and are not used by the entrypoint.
