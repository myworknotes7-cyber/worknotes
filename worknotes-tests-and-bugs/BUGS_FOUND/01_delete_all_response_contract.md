# Bug: /api/me/delete_all response mismatch with frontend contract

## Impact (local MVP)
The frontend expects `POST /api/me/delete_all` to return a JSON object containing the number of deleted notes:
- frontend: `deleteAll(): Promise<{ deleted: number }>` in `frontend/src/app/api/notes.ts`

Backend currently returns:
- `OkResponse(ok=True)` (i.e., `{ "ok": true }`) and does a hard delete of notes and tags.

This causes runtime issues in the UI when the code tries to read `deleted`.

## Repro
1. Seed notes (DEV_MODE=1): `POST /api/dev/seed?reset=1`
2. Call `POST /api/me/delete_all`
3. Observe response body contains only `{ "ok": true }` (no `deleted`).

## Expected
Return `{ "ok": true, "deleted": <int> }` (or at least `{ "deleted": <int> }`) and keep the actual deletion behaviour unchanged.

## Suggested fix (backend)
In `backend/worknotes/api_main.py`:
- change the response_model for `/api/me/delete_all` to `dict` (or a new model), and
- return the count.

In `backend/worknotes/services/note_service.py`:
- update `delete_all_user_data(user_id)` to return the number of deleted notes (count before delete).
