# CODEX_RULES (HARD)

## This archive is a PATCH (NOT a snapshot)

IMPORTANT:
- Do NOT create any new top-level project folders.
- Do NOT wrap changes into a directory like `worknotes_*` or `*_codex`.
- Apply all files directly into the existing repository structure.

The repository root already exists.
All paths in this archive are relative to the repository root.

Correct examples:
- backend/...
- frontend/...
- docs/...
- tests/...

WRONG examples:
- worknotes_observed_patterns_codex/backend/...
- any extra wrapper directory

## No repo duplication
Codex must edit files in-place in the existing repository.
Never copy the whole project into a new folder.
