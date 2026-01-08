from __future__ import annotations

from worknotes.db.session import engine
from worknotes.db.models import Base

async def init_db() -> None:
    """Create tables if they don't exist (MVP-friendly for SQLite)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
