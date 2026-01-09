from __future__ import annotations

from worknotes.core.settings import settings
from worknotes.db.session import engine
from worknotes.db.models import Base
from worknotes.db.fts5 import ensure_notes_fts5_async


def _is_sqlite(url: str) -> bool:
    return url.strip().lower().startswith("sqlite")


async def init_db() -> None:
    """Create tables if they don't exist (MVP-friendly for SQLite).

    Additionally ensures SQLite FTS5 infrastructure (notes_fts + triggers) exists.
    """
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        if _is_sqlite(settings.database_url):
            # Create FTS table + triggers and rebuild once if created now
            await ensure_notes_fts5_async(conn, rebuild_if_created=True)
