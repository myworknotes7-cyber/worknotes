from __future__ import annotations

from worknotes.core.settings import settings
from worknotes.db.session import engine
from worknotes.db.models import Base
from worknotes.db.fts5 import ensure_notes_fts5_async
from sqlalchemy import text


def _is_sqlite(url: str) -> bool:
    return url.strip().lower().startswith("sqlite")


async def init_db() -> None:
    """Create tables if they don't exist (MVP-friendly for SQLite).

    Additionally ensures SQLite FTS5 infrastructure (notes_fts + triggers) exists.
    """
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        if _is_sqlite(settings.database_url):
            cols = await conn.execute(text("PRAGMA table_info(notes)"))
            names = {row[1] for row in cols.fetchall()}
            if "domain" not in names:
                await conn.execute(text("ALTER TABLE notes ADD COLUMN domain VARCHAR"))
            if "file_name" not in names:
                await conn.execute(text("ALTER TABLE notes ADD COLUMN file_name VARCHAR"))
            if "mime" not in names:
                await conn.execute(text("ALTER TABLE notes ADD COLUMN mime VARCHAR"))
            await conn.execute(text("""
                UPDATE notes
                SET file_name = text
                WHERE file_name IS NULL
                  AND text IS NOT NULL
                  AND (
                    text LIKE '%.pdf' OR text LIKE '%.mp3' OR text LIKE '%.mp4' OR text LIKE '%.wav'
                    OR text LIKE '%.png' OR text LIKE '%.jpg' OR text LIKE '%.jpeg' OR text LIKE '%.doc'
                    OR text LIKE '%.docx' OR text LIKE '%.xls' OR text LIKE '%.xlsx' OR text LIKE '%.zip'
                  )
            """))
            doc_cols = await conn.execute(text("PRAGMA table_info(docs)"))
            doc_names = {row[1] for row in doc_cols.fetchall()}
            if "folder_id" not in doc_names:
                await conn.execute(text("ALTER TABLE docs ADD COLUMN folder_id INTEGER"))
            # Create FTS table + triggers and rebuild once if created now
            await ensure_notes_fts5_async(conn, rebuild_if_created=True)
