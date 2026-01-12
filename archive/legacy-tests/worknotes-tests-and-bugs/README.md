# WorkNotes: MVP test pack (local, Telegram ignored)

This archive contains:
- Additional backend tests (drop-in):
  - backend/tests/test_notes_delete_restore_dev.py
  - backend/tests/test_autosort_quick_contract.py
  - backend/tests/test_delete_all_contract.py (xfail until the contract is fixed)
  - backend/tests/helpers/common.py

- BUGS_FOUND/ markdown notes for the issues detected in the current snapshot.

## How to apply
Unzip into the repository root (so paths merge with existing `backend/`).

## How to run backend tests
From `backend/`:
  python -m pip install -r requirements-dev.txt
  python -m pytest -q

Notes:
- These tests use /api/dev/token and /api/dev/seed, so DEV_MODE must be enabled.
