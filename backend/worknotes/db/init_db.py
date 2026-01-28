from __future__ import annotations

from worknotes.core.settings import settings
from worknotes.db.session import engine
from worknotes.db.models import Base
from worknotes.db.fts5 import ensure_notes_fts5_async
from sqlalchemy import text


def _is_sqlite(url: str) -> bool:
    return url.strip().lower().startswith("sqlite")


async def init_db() -> None:
    """Ensure SQLite FTS5 infrastructure (notes_fts + triggers) exists."""
    async with engine.begin() as conn:
        if _is_sqlite(settings.database_url):
            res = await conn.execute(text("SELECT name FROM sqlite_master WHERE type='table' AND name='notes'"))
            if res.scalar_one_or_none() is None:
                raise RuntimeError("DB schema missing. Run `alembic upgrade head` before starting the API.")
            # Create FTS table + triggers and rebuild once if created now
            await ensure_notes_fts5_async(conn, rebuild_if_created=True)
