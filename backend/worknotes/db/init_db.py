from __future__ import annotations

import os

from worknotes.core.settings import settings
from worknotes.db.session import engine
from worknotes.db.fts5 import ensure_notes_fts5_async
from sqlalchemy import text


def _is_sqlite(url: str) -> bool:
    return url.strip().lower().startswith("sqlite")


async def _init_fts(conn) -> None:
    if os.getenv("DISABLE_FTS") == "1":
        # FTS setup can hang on some test environments; allow skipping in pytest.
        return
    await ensure_notes_fts5_async(conn, rebuild_if_created=True)


async def init_db() -> None:
    """Ensure SQLite FTS5 infrastructure (notes_fts + triggers) exists."""
    if os.getenv("DISABLE_INIT_DB") == "1":
        # Emergency escape hatch if init_db blocks in CI or local test runs.
        return
    async with engine.begin() as conn:
        if _is_sqlite(settings.database_url):
            res = await conn.execute(text("SELECT name FROM sqlite_master WHERE type='table' AND name='notes'"))
            if res.scalar_one_or_none() is None:
                raise RuntimeError("DB schema missing. Run `alembic upgrade head` before starting the API.")
            await _init_fts(conn)
