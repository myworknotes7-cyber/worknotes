from __future__ import annotations

from typing import Iterable
from datetime import datetime

from sqlalchemy import delete, func, select

from worknotes.core.settings import settings
from worknotes.db.models import DomainRule, Note, Tag, User, ObservedPattern, FileKindRule, Doc, DocFolder
from worknotes.db.session import SessionLocal

SEED_MARKER = "[seed]"
NR_SEED_MARKER = "[nr-seed]"
E2E_MARKER = "[E2E]"
FILES_SEED_MARKER = "[seed-files]"
E2E_SEED_VERSION = "e2e-2026-01-22"

E2E_DOMAINS = [
    ("e2e-primary.example", "#e2e-primary"),
    ("e2e-secondary.example", "#e2e-secondary"),
    ("backend.local", "#backend"),
]

SEED_DOMAINS = [
    ("youtube.com", "suggest", "#video", True, True),
    ("docs.google.com", "suggest", "#doc", True, True),
    ("backend.local", "suggest", "#backend", True, True),
]

NR_SEED_DOMAINS = [
    ("conflict-nr-a.example", "#alpha"),
    ("conflict-nr-b.example", "#beta"),
]

USER_TAGS = ["#work", "#idea", "#todo", "#read", "#code"]
LARGE_USER_TAGS = [
    "#work",
    "#idea",
    "#todo",
    "#read",
    "#code",
    "#devops",
    "#design",
    "#bug",
    "#mvp",
    "#plan",
    "#docs",
    "#research",
]
SYSTEM_TAGS = ["#video", "#audio", "#photo", "#doc", "#linkfile"]

RULES_PAYLOAD = {
    "auto_video": True,
    "auto_audio": True,
    "auto_photo": True,
    "auto_document": True,
    "auto_link_files": True,
    "link_file_exts": ["pdf", "zip", "mp3", "mp4", "docx", "xlsx"],
}


def _seed_text(text: str) -> str:
    return f"{SEED_MARKER} {text}".strip()


async def _get_or_create_tag(s, user_id: int, name: str) -> tuple[Tag, bool]:
    res = await s.execute(select(Tag).where(Tag.user_id == user_id, Tag.name == name))
    tag = res.scalar_one_or_none()
    if tag:
        return tag, False
    tag = Tag(user_id=user_id, name=name)
    s.add(tag)
    await s.flush()
    return tag, True


async def _ensure_tags(s, user_id: int, names: Iterable[str]) -> tuple[dict[str, Tag], int]:
    out: dict[str, Tag] = {}
    created = 0
    for name in names:
        tag, is_new = await _get_or_create_tag(s, user_id, name)
        out[name] = tag
        if is_new:
            created += 1
    return out, created


async def _create_note(
    s,
    user_id: int,
    note_type: str,
    text: str,
    status: str = "active",
    tags: list[Tag] | None = None,
    mark_seed: bool = True,
    is_pinned: bool = False,
) -> Note:
    """
    IMPORTANT (Async SQLAlchemy):
    - Do NOT use note.tags.append(...) / extend(...) after flush.
      It can trigger a lazy-load of the relationship and crash with MissingGreenlet.
    - Instead assign the collection once on a new object BEFORE flush/commit.
    """
    note = Note(
        user_id=user_id,
        type=note_type,
        text=_seed_text(text) if mark_seed else text,
        status=status,
        is_pinned=is_pinned,
    )

    # Assign relationship collection upfront (no lazy-load on a new Note)
    if tags:
        note.tags = list(tags)

    s.add(note)
    await s.flush()
    return note


async def _totals(s, user_id: int) -> dict:
    active_notes = await s.execute(
        select(func.count())
        .select_from(Note)
        .where(Note.user_id == user_id, Note.status.in_(("active", "processing")))
    )
    inbox_now = await s.execute(
        select(func.count())
        .select_from(Note)
        .where(
            Note.user_id == user_id,
            Note.status.in_(("active", "processing")),
            ~Note.tags.any(),
        )
    )
    notes = await s.execute(select(func.count()).select_from(Note).where(Note.user_id == user_id))
    tags = await s.execute(select(func.count()).select_from(Tag).where(Tag.user_id == user_id))
    rules = await s.execute(select(func.count()).select_from(DomainRule).where(DomainRule.user_id == user_id))
    patterns = await s.execute(select(func.count()).select_from(ObservedPattern).where(ObservedPattern.user_id == user_id))
    file_rules = await s.execute(select(func.count()).select_from(FileKindRule).where(FileKindRule.user_id == user_id))
    docs = await s.execute(select(func.count()).select_from(Doc).where(Doc.user_id == user_id))
    folders = await s.execute(select(func.count()).select_from(DocFolder).where(DocFolder.user_id == user_id))
    return {
        "active_notes": int(active_notes.scalar_one()),
        "inbox_now": int(inbox_now.scalar_one()),
        "notes": int(notes.scalar_one()),
        "tags": int(tags.scalar_one()),
        "domain_rules": int(rules.scalar_one()),
        "observed_patterns": int(patterns.scalar_one()),
        "file_kind_rules": int(file_rules.scalar_one()),
        "docs": int(docs.scalar_one()),
        "folders": int(folders.scalar_one()),
    }
