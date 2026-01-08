from __future__ import annotations

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import event

from worknotes.core.settings import settings


def _is_sqlite(url: str) -> bool:
    return url.strip().lower().startswith("sqlite")


_connect_args: dict = {}
if _is_sqlite(settings.database_url):
    # aiosqlite: wait for locks (seconds)
    _connect_args = {"timeout": 30}

engine = create_async_engine(
    settings.database_url,
    pool_pre_ping=True,
    connect_args=_connect_args,
)

# SQLite tuning (safe defaults for MVP)
if _is_sqlite(settings.database_url):
    @event.listens_for(engine.sync_engine, "connect")
    def _sqlite_on_connect(dbapi_conn, connection_record):  # pragma: no cover
        try:
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA journal_mode=WAL;")
            cur.execute("PRAGMA synchronous=NORMAL;")
            cur.execute("PRAGMA foreign_keys=ON;")
            cur.execute("PRAGMA busy_timeout=5000;")
            cur.close()
        except Exception:
            pass

SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
