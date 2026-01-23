# CODEX_TESTS (Playwright + Pytest)

## Non-negotiable requirements
1) Playwright MUST test the new UI functionality.
2) Playwright MUST run inside a Docker container.
3) Playwright MUST launch a real browser in the container (headed), not purely headless.
4) Pytest MUST cover backend logic changes (at least smoke + main edge-cases).

---

## 1) Playwright (frontend E2E)

### What Codex must do in the repo
- Ensure `@playwright/test` is installed in `frontend/`.
- Add or update scripts in `frontend/package.json`:
  - `test:e2e` -> `playwright test`
  - `test:e2e:headed` -> `playwright test --headed`
- Ensure Playwright config exists at `frontend/playwright.config.ts` (or `.js`).
- Implement E2E specs in `frontend/tests/e2e/*.spec.ts` that verify the NEW UI behavior.

### Minimal E2E spec expectations
The spec must:
- Open the app
- Perform the exact new UI flow(s)
- Assert visible UI state changes (text, counters, labels, selected items, etc.)

---

## 2) Run Playwright in Docker (headed)

### Why headed inside Docker needs X
A headed Chromium inside Docker requires an X server. We will use `xvfb-run`.

### Provided in this patch
- `tests/e2e/Dockerfile.playwright`
- `tests/e2e/run_e2e.sh`

### How it should work
- The Docker image installs frontend deps and Playwright.
- It starts the frontend dev server (or preview server) inside the container.
- It runs Playwright using `xvfb-run -a` and `--headed`.

### Command (example)
From repo root:
- `docker build -f tests/e2e/Dockerfile.playwright -t worknotes-e2e .`
- `docker run --rm -it worknotes-e2e`

If your flow requires backend running too, Codex must either:
- start backend inside the same container before running tests, OR
- provide a `tests/e2e/docker-compose.e2e.yml` that starts backend+frontend and then runs the Playwright service.

Recommended (integration E2E with backend + frontend):
- `docker compose -f tests/e2e/docker-compose.e2e.yml up --build --abort-on-container-exit --exit-code-from playwright`

---

## 3) Pytest (backend)

### What Codex must do
- Add/extend tests under `backend/tests/` (preferred) or `tests/backend/` (fallback).
- Ensure tests can run via:
  - `pytest -q`

### Minimal coverage expectations
- Smoke test: app starts / key modules import
- Main business rules updated in the patch are covered by deterministic unit tests

---

## Acceptance
A PR/patch is NOT DONE unless:
- `pytest -q` passes
- Playwright runs in Docker and passes in headed mode (via `xvfb-run ... --headed`)
