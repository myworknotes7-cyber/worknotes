# Expanded STRICT UI test suite (Playwright)

These tests validate:
- UI counters on Home are *exactly equal* to `/api/boxes/summary`
- Every key UI action is additionally verified via API (note status/pin, summary deltas)
- Telegram integration is ignored; we stub Telegram WebApp and use `/api/dev/token` + `/api/dev/seed`

## Prerequisites
- Backend started with `DEV_MODE=1`
- Frontend started with Vite dev server (with `/api` proxy to backend)

## Run
From `frontend/`:
```bash
npm run test:e2e
```

Optionally use `PLAYWRIGHT_BASE_URL`:
```bash
PLAYWRIGHT_BASE_URL=http://localhost:5173 npm run test:e2e
```

## Notes
- Tests rely on `data-testid` on Home tiles: `tile-*`, plus autosort split button `autosort-run`.
- API calls are performed via Playwright `request` fixture against the same baseURL (Vite proxy).
