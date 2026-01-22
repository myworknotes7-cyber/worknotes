# CODEX_APPLY_PATCH

## Goal
Apply this ZIP as a patch over the existing WorkNotes repository root.

## Checklist (MUST)
- The ZIP root must contain only normal repo folders like `backend/`, `frontend/`, `docs/`, `tests/`.
- There must be NO wrapper folder such as `worknotes_*`.

## Apply
Unzip into the repository root so files overlay existing paths 1:1.

If a file already exists, it should be overwritten by the patch version.
If a file does not exist yet, it should be created at that exact path.
