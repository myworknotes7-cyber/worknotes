from __future__ import annotations

import re

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from worknotes.core.settings import settings

# --------------------------------------------
# SQLite FTS5 for notes.text
# --------------------------------------------
#
# - External content FTS5 table: notes_fts(text) linked to notes(id)
# - Triggers keep the index in sync on INSERT/UPDATE/DELETE
# - Rebuild command is available for initial indexing or recovery
#
# Notes schema assumptions:
#   notes(id INTEGER PRIMARY KEY, text TEXT NULL, ...)
#

FTS_TABLE = "notes_fts"
CONTENT_TABLE = "notes"
FTS_COLUMN = "text"


def _is_sqlite(url: str) -> bool:
    return url.strip().lower().startswith("sqlite")


DDL_FTS = f"""CREATE VIRTUAL TABLE IF NOT EXISTS {FTS_TABLE}
USING fts5(
  {FTS_COLUMN},
  content='{CONTENT_TABLE}',
  content_rowid='id',
  tokenize='unicode61 remove_diacritics 2'
);
"""


# IMPORTANT:
# Each trigger definition must be executed as a SINGLE statement (CREATE TRIGGER ... END;).
# Do NOT split by semicolons inside the trigger body.
TRIGGER_AI = f"""CREATE TRIGGER IF NOT EXISTS {CONTENT_TABLE}_ai
AFTER INSERT ON {CONTENT_TABLE}
BEGIN
  INSERT INTO {FTS_TABLE}(rowid, {FTS_COLUMN})
  VALUES (new.id, COALESCE(new.{FTS_COLUMN}, ''));
END;
"""

TRIGGER_AD = f"""CREATE TRIGGER IF NOT EXISTS {CONTENT_TABLE}_ad
AFTER DELETE ON {CONTENT_TABLE}
BEGIN
  INSERT INTO {FTS_TABLE}({FTS_TABLE}, rowid, {FTS_COLUMN})
  VALUES('delete', old.id, COALESCE(old.{FTS_COLUMN}, ''));
END;
"""

TRIGGER_AU = f"""CREATE TRIGGER IF NOT EXISTS {CONTENT_TABLE}_au
AFTER UPDATE ON {CONTENT_TABLE}
BEGIN
  INSERT INTO {FTS_TABLE}({FTS_TABLE}, rowid, {FTS_COLUMN})
  VALUES('delete', old.id, COALESCE(old.{FTS_COLUMN}, ''));
  INSERT INTO {FTS_TABLE}(rowid, {FTS_COLUMN})
  VALUES (new.id, COALESCE(new.{FTS_COLUMN}, ''));
END;
"""


async def _sqlite_object_exists(conn: AsyncConnection, *, name: str, obj_type: str) -> bool:
    res = await conn.execute(
        text("SELECT 1 FROM sqlite_master WHERE type=:t AND name=:n LIMIT 1"),
        {"t": obj_type, "n": name},
    )
    return res.first() is not None


async def ensure_notes_fts5_async(
    conn: AsyncConnection,
    *,
    rebuild_if_created: bool = True,
) -> bool:
    """Ensure FTS5 table+triggers exist for SQLite. Idempotent.

    Returns:
        created_now: True if FTS table did not exist before this call.
    """
    if not _is_sqlite(settings.database_url):
        return False

    created_now = not await _sqlite_object_exists(conn, name=FTS_TABLE, obj_type="table")

    # Create FTS table
    await conn.execute(text(DDL_FTS))

    # Create triggers
    await conn.execute(text(TRIGGER_AI))
    await conn.execute(text(TRIGGER_AD))
    await conn.execute(text(TRIGGER_AU))

    if rebuild_if_created and created_now:
        await rebuild_notes_fts5_async(conn)

    return created_now


async def rebuild_notes_fts5_async(conn: AsyncConnection) -> None:
    """Rebuild the FTS5 index from notes table."""
    if not _is_sqlite(settings.database_url):
        return
    await conn.execute(text(f"INSERT INTO {FTS_TABLE}({FTS_TABLE}) VALUES('rebuild');"))


async def optimize_notes_fts5_async(conn: AsyncConnection) -> None:
    """Optional maintenance: optimize FTS segments."""
    if not _is_sqlite(settings.database_url):
        return
    await conn.execute(text(f"INSERT INTO {FTS_TABLE}({FTS_TABLE}) VALUES('optimize');"))


# -----------------------------
# MATCH query builder (MVP)
# -----------------------------
#
# Strategy:
# - Split input by whitespace
# - For “word-like” tokens => prefix search token*
# - For other tokens => phrase quoted "token"
# - Join tokens with spaces (FTS interprets as AND)
#
# We intentionally do NOT allow operators (OR, NOT, NEAR, etc.) from user input.
#


_WORD_RE = re.compile(r"[0-9A-Za-zА-Яа-яЁё_]+$", re.UNICODE)


def build_fts5_match_query(user_query: str) -> str:
    q = (user_query or "").strip()
    if not q:
        return ""

    parts: list[str] = []
    for raw in q.split():
        t = raw.strip()
        if not t:
            continue

        # Strip wrapping quotes
        if len(t) >= 2 and ((t[0] == '"' and t[-1] == '"') or (t[0] == "'" and t[-1] == "'")):
            t = t[1:-1].strip()
            if not t:
                continue

        if _WORD_RE.fullmatch(t):
            parts.append(f"{t}*")
        else:
            t_esc = t.replace('"', '""')
            parts.append(f'"{t_esc}"')

    return " ".join(parts)
