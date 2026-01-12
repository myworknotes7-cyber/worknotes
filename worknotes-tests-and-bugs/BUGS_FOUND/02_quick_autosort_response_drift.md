# Bug/Drift: Quick AutoSort response shape differs from frontend type

## Context
Endpoint: `POST /api/inbox/auto_sort` (Quick Apply on Home)

Backend response model:
- `AutoSortQuickApplyResponse` extends `AutoSortStats` and includes:
  - `run_id` (optional)
  - `applied_count` (int)
  - `skipped_count` (int)
  - plus stats: `total`, `video`, `audio`, `photo`, `document`, `linkfile`

Frontend currently types it as:
- `AutoSortQuickApplyResponse = { run_id?, applied_total?, applied_count?, total?, by_rule? }`
  in `frontend/src/app/api/inbox.ts`

`Home.tsx` can still show a basic message because it falls back to `applied_count` or `total`,
but `by_rule` is never present and the TS type is misleading.

## Expected
Align the frontend type to backend response and (optionally) update Home UI to show breakdown based on `AutoSortStats`
(video/audio/photo/document/linkfile), or extend backend to return a `by_tag`/`by_rule` breakdown if desired.

## Suggested fix (frontend)
Update `frontend/src/app/api/inbox.ts`:
- replace `applied_total` and `by_rule` with `skipped_count` and the stats fields,
- keep `run_id` and `applied_count`.

(Optional) In `Home.tsx`, format breakdown using the stats fields.
