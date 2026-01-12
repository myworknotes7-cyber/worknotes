import re
from datetime import date, datetime, time, timedelta
from sqlalchemy import select, func, delete, update, or_, cast, String, text
from sqlalchemy.orm import selectinload

from worknotes.db.models import Note, Tag, DomainRule
from worknotes.db.session import SessionLocal
from worknotes.schemas import UserRules, AutoSortStats, BoxesSummary, NotesPage
from worknotes.services.user_service import get_user_rules
from worknotes.services.domain_service import match_rule


try:
    # Preferred: shared helper from db/fts5.py
    from worknotes.db.fts5 import build_fts5_match_query  # type: ignore
except Exception:
    # Fallback: conservative tokenizer for MVP (no operators allowed)
    _TOKEN_RE = re.compile(r"[\w]+", re.UNICODE)

    def build_fts5_match_query(user_query: str) -> str:
        q = (user_query or "").strip()
        if not q:
            return ""
        parts: list[str] = []
        for raw in q.split():
            t = raw.strip().strip('"').strip("'")
            if not t:
                continue
            if _TOKEN_RE.fullmatch(t):
                parts.append(f"{t}*")
            else:
                escaped = t.replace('"', '""')
                parts.append(f'"{escaped}"')

        return " ".join(parts)

URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)

SYSTEM_TAGS = {
    "video": "#video",
    "audio": "#audio",
    "voice": "#audio",
    "photo": "#photo",
    "document": "#doc",
    "linkfile": "#linkfile",
}
BOX_TO_SYS_TAG = {
    "video": "#video",
    "audio": "#audio",
    "photo": "#photo",
    "doc": "#doc",
    "linkfile": "#linkfile",
}

def _infer_type(message_type: str, text: str | None) -> str:
    if message_type in {"photo","document","voice","audio","video"}:
        return message_type
    if text and URL_RE.search(text):
        return "link"
    return "text" if text else "other"

def _preview(text: str | None, limit: int = 520) -> str:
    if not text:
        return ""
    t = text.strip()
    return t if len(t) <= limit else t[:limit].rstrip() + "…"

def _first_url(text: str | None) -> str | None:
    if not text:
        return None
    m = URL_RE.search(text)
    return m.group(0) if m else None

def _url_endswith(text: str | None, exts: list[str]) -> bool:
    url = _first_url(text)
    if not url:
        return False
    url_l = url.lower().split("?")[0].split("#")[0]
    return any(url_l.endswith("." + e.lower().lstrip(".")) for e in exts)

async def _get_or_create_tag(s, user_id: int, name: str) -> Tag:
    res = await s.execute(select(Tag).where(Tag.user_id == user_id, Tag.name == name))
    tag = res.scalar_one_or_none()
    if tag:
        return tag
    tag = Tag(user_id=user_id, name=name)
    s.add(tag)
    await s.flush()
    return tag

async def _domain_suggestion(user_id: int, note: Note) -> tuple[str | None, str | None, str | None]:
    """Return (mode, tag_name, matched_domain) if rule matches note's url."""
    url = _first_url(note.text)
    if not url:
        return None, None, None
    rule = await match_rule(user_id, url)
    if not rule:
        return None, None, None
    return rule.mode, rule.tag_name, rule.domain

async def _apply_auto_rules_to_note(user_id: int, note: Note) -> str | None:
    rules_dict = await get_user_rules(user_id)
    rules = UserRules(**rules_dict)

    if note.type == "video" and rules.auto_video:
        return SYSTEM_TAGS["video"]
    if note.type in {"audio", "voice"} and rules.auto_audio:
        return SYSTEM_TAGS["audio"]
    if note.type == "photo" and rules.auto_photo:
        return SYSTEM_TAGS["photo"]
    if note.type == "document" and rules.auto_document:
        return SYSTEM_TAGS["document"]
    if note.type == "link" and rules.auto_link_files and _url_endswith(note.text, rules.link_file_exts):
        return SYSTEM_TAGS["linkfile"]
    return None

async def create_note(user_id: int, message_type: str, text: str | None, file_id: str | None) -> Note:
    async with SessionLocal() as s:
        note = Note(
            user_id=user_id,
            type=_infer_type(message_type, text),
            text=text,
            file_id=file_id,
            status="active",
        )
        s.add(note)
        await s.flush()

        # domain auto-rule (если включено)
        dom_mode, dom_tag, dom_domain = await _domain_suggestion(user_id, note)
        if dom_mode == "auto" and dom_tag:
            tag = await _get_or_create_tag(s, user_id, dom_tag)
            note.tags.append(tag)

        sys_tag = await _apply_auto_rules_to_note(user_id, note)
        if sys_tag:
            tag = await _get_or_create_tag(s, user_id, sys_tag)
            note.tags.append(tag)

        await s.commit()
        await s.refresh(note)
        return note

def _active_filter():
    return (Note.status == "active")

async def inbox_count(user_id: int) -> int:
    async with SessionLocal() as s:
        q = select(func.count()).select_from(Note).where(
            Note.user_id == user_id,
            _active_filter(),
            ~Note.tags.any(),
        )
        res = await s.execute(q)
        return int(res.scalar_one())

async def get_next_inbox_note(user_id: int, exclude_ids: list[int] | None = None) -> Note | None:
    exclude_ids = exclude_ids or []
    async with SessionLocal() as s:
        q = (
            select(Note)
            .options(selectinload(Note.tags))
            .where(
                Note.user_id == user_id,
                _active_filter(),
                ~Note.tags.any(),
            )
        )
        if exclude_ids:
            q = q.where(~Note.id.in_(exclude_ids))
        q = q.order_by(Note.created_at.asc()).limit(1)
        res = await s.execute(q)
        return res.scalar_one_or_none()

async def recent_tags(user_id: int, limit: int = 10) -> list[Tag]:
    async with SessionLocal() as s:
        res = await s.execute(select(Tag).where(Tag.user_id == user_id).order_by(Tag.created_at.desc()).limit(limit))
        return list(res.scalars().all())

async def list_tags(user_id: int, query: str | None, limit: int, offset: int) -> tuple[list[Tag], int]:
    q = select(Tag).where(Tag.user_id == user_id)
    if query:
        qq = query.strip()
        if qq:
            q = q.where(Tag.name.ilike(f"%{qq}%"))
    q_total = select(func.count()).select_from(q.subquery())
    q_items = q.order_by(Tag.created_at.desc()).limit(limit).offset(offset)
    async with SessionLocal() as s:
        total = int((await s.execute(q_total)).scalar_one())
        items = list((await s.execute(q_items)).scalars().all())
        return items, total

async def add_tag_to_note(user_id: int, note_id: int, tag_name: str) -> None:
    name = tag_name.strip()
    if not name:
        raise ValueError("empty tag")
    if not name.startswith("#"):
        name = "#" + name
    if len(name) > 32:
        raise ValueError("tag too long")

    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.id == note_id, Note.user_id == user_id).options(selectinload(Note.tags)))
        note = res.scalar_one()
        tag = await _get_or_create_tag(s, user_id, name)

        if all(t.id != tag.id for t in note.tags):
            note.tags.append(tag)

        await s.commit()

async def remove_tag_from_note(user_id: int, note_id: int, tag_name: str) -> None:
    name = tag_name.strip()
    if not name:
        raise ValueError("empty tag")
    if not name.startswith("#"):
        name = "#" + name
    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.id == note_id, Note.user_id == user_id).options(selectinload(Note.tags)))
        note = res.scalar_one()
        note.tags = [t for t in note.tags if t.name != name]
        await s.commit()


async def replace_note_tags(user_id: int, note_id: int, tag_names: list[str]) -> Note:
    """Replace note tags with the provided list.

    Used by the manual inbox flow (PATCH /api/notes/{id}).
    - Normalizes tag names (#prefix, trimming)
    - De-duplicates while preserving order
    - Creates missing tags for the user
    """
    # Normalize + validate
    norm: list[str] = []
    seen: set[str] = set()
    for raw in (tag_names or []):
        name = (raw or "").strip()
        if not name:
            continue
        if not name.startswith("#"):
            name = "#" + name
        if len(name) > 32:
            raise ValueError("tag too long")
        if name not in seen:
            seen.add(name)
            norm.append(name)

    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.id == note_id, Note.user_id == user_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one()

        tags: list[Tag] = []
        for name in norm:
            tags.append(await _get_or_create_tag(s, user_id, name))

        # Relationship is loaded via selectinload, safe to replace.
        note.tags = tags
        await s.commit()

        # Re-load with tags eagerly to avoid async lazy-load issues.
        res2 = await s.execute(
            select(Note)
            .where(Note.id == note_id, Note.user_id == user_id)
            .options(selectinload(Note.tags))
        )
        return res2.scalar_one()

async def toggle_pin(user_id: int, note_id: int) -> bool:
    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.id == note_id, Note.user_id == user_id))
        note = res.scalar_one()
        note.is_pinned = not note.is_pinned
        await s.commit()
        return bool(note.is_pinned)

async def archive_note(user_id: int, note_id: int) -> None:
    async with SessionLocal() as s:
        await s.execute(update(Note).where(Note.id == note_id, Note.user_id == user_id).values(status="archived"))
        await s.commit()

async def unarchive_note(user_id: int, note_id: int) -> None:
    async with SessionLocal() as s:
        await s.execute(update(Note).where(Note.id == note_id, Note.user_id == user_id).values(status="active"))
        await s.commit()

async def delete_note(user_id: int, note_id: int) -> None:
    # soft delete to allow Undo
    async with SessionLocal() as s:
        await s.execute(update(Note).where(Note.id == note_id, Note.user_id == user_id).values(status="deleted"))
        await s.commit()

async def restore_note(user_id: int, note_id: int) -> None:
    async with SessionLocal() as s:
        await s.execute(update(Note).where(Note.id == note_id, Note.user_id == user_id).values(status="active"))
        await s.commit()

async def purge_deleted(user_id: int) -> int:
    async with SessionLocal() as s:
        res = await s.execute(select(func.count()).select_from(Note).where(Note.user_id==user_id, Note.status=="deleted"))
        cnt = int(res.scalar_one())
        await s.execute(delete(Note).where(Note.user_id == user_id, Note.status == "deleted"))
        await s.commit()
        return cnt

async def delete_all_user_data(user_id: int) -> int:
    async with SessionLocal() as s:
        res = await s.execute(select(func.count()).select_from(Note).where(Note.user_id == user_id))
        cnt = int(res.scalar_one())
        await s.execute(delete(Note).where(Note.user_id == user_id))
        await s.execute(delete(Tag).where(Tag.user_id == user_id))
        await s.commit()
        return cnt

async def auto_sort_inbox(user_id: int) -> AutoSortStats:
    stats = AutoSortStats(total=0)
    rules_dict = await get_user_rules(user_id)
    rules = UserRules(**rules_dict)

    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .options(selectinload(Note.tags))
            .where(
                Note.user_id == user_id,
                _active_filter(),
                ~Note.tags.any(),
            )
            .order_by(Note.created_at.asc())
        )
        notes = list(res.scalars().all())
        stats.total = len(notes)

        for note in notes:
            sys_tag = None
            if note.type == "video" and rules.auto_video:
                sys_tag = SYSTEM_TAGS["video"]; stats.video += 1
            elif note.type in {"audio","voice"} and rules.auto_audio:
                sys_tag = SYSTEM_TAGS["audio"]; stats.audio += 1
            elif note.type == "photo" and rules.auto_photo:
                sys_tag = SYSTEM_TAGS["photo"]; stats.photo += 1
            elif note.type == "document" and rules.auto_document:
                sys_tag = SYSTEM_TAGS["document"]; stats.document += 1
            elif note.type == "link" and rules.auto_link_files and _url_endswith(note.text, rules.link_file_exts):
                sys_tag = SYSTEM_TAGS["linkfile"]; stats.linkfile += 1

            if sys_tag:
                tag = await _get_or_create_tag(s, user_id, sys_tag)
                note.tags.append(tag)

        await s.commit()
    return stats

import asyncio

def note_to_out(note: Note, suggested_tag: str | None = None, suggested_domain: str | None = None):
    from worknotes.schemas import NoteOut
    return NoteOut(
        id=note.id,
        type=note.type,  # type: ignore
        text_preview=_preview(note.text),
        url=_first_url(note.text),
        created_at=note.created_at.isoformat(),
        is_pinned=bool(note.is_pinned),
        status=note.status,
        tags=[t.name for t in (note.tags or [])],
        suggested_tag=suggested_tag,
        suggested_domain=suggested_domain,
    )

async def boxes_summary(user_id: int) -> BoxesSummary:
    async with SessionLocal() as s:
        # base queries
        inbox_q = select(func.count()).select_from(Note).where(Note.user_id==user_id, Note.status=="active", ~Note.tags.any())
        archived_q = select(func.count()).select_from(Note).where(Note.user_id==user_id, Note.status=="archived")
        deleted_q = select(func.count()).select_from(Note).where(Note.user_id==user_id, Note.status=="deleted")

        def sys_count(tag_name: str) -> "select":
            return select(func.count()).select_from(Note).where(
                Note.user_id==user_id,
                Note.status=="active",
                Note.tags.any(Tag.name == tag_name),
            )

        inbox = int((await s.execute(inbox_q)).scalar_one())
        archived = int((await s.execute(archived_q)).scalar_one())
        deleted = int((await s.execute(deleted_q)).scalar_one())
        video = int((await s.execute(sys_count("#video"))).scalar_one())
        audio = int((await s.execute(sys_count("#audio"))).scalar_one())
        photo = int((await s.execute(sys_count("#photo"))).scalar_one())
        doc = int((await s.execute(sys_count("#doc"))).scalar_one())
        linkfile = int((await s.execute(sys_count("#linkfile"))).scalar_one())

        return BoxesSummary(
            inbox=inbox, video=video, audio=audio, photo=photo, doc=doc, linkfile=linkfile, archived=archived, deleted=deleted
        )

async def list_notes_by_box(user_id: int, box: str, limit: int, offset: int) -> NotesPage:
    limit = max(1, min(limit, 50))
    offset = max(0, offset)

    async with SessionLocal() as s:
        base = select(Note).options(selectinload(Note.tags)).where(Note.user_id == user_id)

        if box == "inbox":
            filt = (Note.status=="active") & (~Note.tags.any())
            q = base.where(filt).order_by(Note.created_at.desc())
        elif box in BOX_TO_SYS_TAG:
            tag_name = BOX_TO_SYS_TAG[box]
            q = base.where(Note.status=="active", Note.tags.any(Tag.name == tag_name)).order_by(Note.created_at.desc())
        elif box == "archived":
            q = base.where(Note.status=="archived").order_by(Note.created_at.desc())
        elif box == "deleted":
            q = base.where(Note.status=="deleted").order_by(Note.created_at.desc())
        else:
            raise ValueError("unknown box")

        total = int((await s.execute(select(func.count()).select_from(q.subquery()))).scalar_one())
        items = list((await s.execute(q.limit(limit).offset(offset))).scalars().all())
        return NotesPage(items=[note_to_out(n) for n in items], total=total, offset=offset, limit=limit)


async def list_notes_by_tag(user_id: int, tag_name: str, limit: int, offset: int) -> NotesPage:
    limit = max(1, min(limit, 50))
    offset = max(0, offset)
    if not tag_name.startswith("#"):
        tag_name = "#" + tag_name

    async with SessionLocal() as s:
        q = (
            select(Note)
            .options(selectinload(Note.tags))
            .where(
                Note.user_id == user_id,
                Note.status == "active",
                Note.tags.any(Tag.name == tag_name),
            )
            .order_by(Note.created_at.desc())
        )
        total = int((await s.execute(select(func.count()).select_from(q.subquery()))).scalar_one())
        items = list((await s.execute(q.limit(limit).offset(offset))).scalars().all())
        return NotesPage(items=[note_to_out(n) for n in items], total=total, offset=offset, limit=limit)


def _split_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [x.strip() for x in value.split(",") if x.strip()]


def _norm_tag(name: str) -> str:
    n = (name or "").strip()
    if not n:
        return ""
    if not n.startswith("#"):
        n = "#" + n
    if len(n) > 32:
        raise ValueError("tag too long")
    return n


def _date_from(d: date) -> datetime:
    return datetime.combine(d, time.min)


def _date_to_exclusive(d: date) -> datetime:
    # inclusive 'to' in API -> < next day 00:00
    return datetime.combine(d + timedelta(days=1), time.min)


async def list_notes_filtered(
    user_id: int,
    *,
    box: str = "inbox",
    status: str | None = None,
    tag: str | None = None,
    tags: str | None = None,      # CSV
    domains: str | None = None,   # CSV
    q: str | None = None,
    created_from: date | None = None,
    created_to: date | None = None,
    pinned: bool | None = None,
    limit: int = 20,
    offset: int = 0,
) -> NotesPage:
    """Universal notes list with search & filters (DB-side).

    Backward compatible:
    - box=... behaves like list_notes_by_box
    - tag=... behaves like list_notes_by_tag

    New:
    - status (inbox|active|archived|deleted|all) has priority over box
    - q: full-text search via SQLite FTS5 (MATCH + bm25)
    - tags: CSV, matches ANY of provided tags
    - domains: CSV, substring match in text
    - created_from/created_to: by Note.created_at (created_to inclusive)
    - pinned: robust filter for Note.is_pinned (bool/int/text)

    Notes:
    - If FTS table is missing, q-search falls back to substring search.
    """
    limit = max(1, min(int(limit), 50))
    offset = max(0, int(offset))

    box_l = (box or "inbox").strip().lower()
    status_l = status.strip().lower() if status else None

    # collect tags from tag + tags(csv)
    tag_names_raw: list[str] = []
    if tag:
        tag_names_raw.append(tag)
    tag_names_raw.extend(_split_csv(tags))

    tag_names: list[str] = []
    seen: set[str] = set()
    for raw in tag_names_raw:
        n = _norm_tag(raw)
        if n and n not in seen:
            seen.add(n)
            tag_names.append(n)

    domain_list = [d.lower() for d in _split_csv(domains)]
    q_raw = (q or "").strip()

    async with SessionLocal() as s:
        # -----------------------------
        # Build base filters (without q)
        # -----------------------------
        base = select(Note).options(selectinload(Note.tags)).where(Note.user_id == user_id)

        # status mapping (priority)
        if status_l:
            if status_l in ("all",):
                # Global scope: do not constrain by Note.status and do not apply "inbox" rules.
                pass
            elif status_l == "inbox":
                base = base.where(Note.status == "active", ~Note.tags.any())
            elif status_l in ("active", "archived", "deleted"):
                base = base.where(Note.status == status_l)
            else:
                raise ValueError("invalid status")
        else:
            # box mapping (legacy)
            if box_l in ("all",):
                # Global scope for /box/all
                pass
            elif box_l in ("inbox", "active"):
                base = base.where(Note.status == "active", ~Note.tags.any())
            elif box_l in SYSTEM_TAGS:
                tag_name_sys = SYSTEM_TAGS[box_l]
                base = base.where(Note.status == "active", Note.tags.any(Tag.name == tag_name_sys))
            elif box_l == "archived":
                base = base.where(Note.status == "archived")
            elif box_l == "deleted":
                base = base.where(Note.status == "deleted")
            else:
                base = base.where(Note.status == "active", ~Note.tags.any())

        # tags filter (ANY)
        if tag_names:
            base = base.where(or_(*[Note.tags.any(Tag.name == t) for t in tag_names]))

        # domains filter (substring match in text)
        if domain_list:
            conds = []
            for d in domain_list:
                like = f"%{d}%"
                conds.append(func.lower(Note.text).like(like))
            base = base.where(or_(*conds))

        # date range
        if created_from is not None:
            base = base.where(Note.created_at >= _date_from(created_from))
        if created_to is not None:
            base = base.where(Note.created_at < _date_to_exclusive(created_to))

        # pinned filter (robust for sqlite: bool/int/text)
        if pinned is not None:
            v = func.lower(cast(Note.is_pinned, String))
            if pinned:
                base = base.where(
                    or_(
                        Note.is_pinned.is_(True),
                        Note.is_pinned == 1,
                        v.in_(["true", "1", "t", "yes", "y", "on"]),
                    )
                )
            else:
                base = base.where(
                    or_(
                        Note.is_pinned.is_(False),
                        Note.is_pinned == 0,
                        Note.is_pinned.is_(None),
                        v.in_(["false", "0", "f", "no", "n", "off", ""]),
                    )
                )

        # ---------------------------------
        # q-search: FTS5 MATCH + bm25
        # ---------------------------------
        if q_raw:
            match_q = build_fts5_match_query(q_raw)
            if match_q:
                try:
                    # We implement FTS via raw SQL to keep stable ordering by bm25,
                    # then load Note objects in a second step (preserving order).
                    where_sql: list[str] = ["n.user_id = :user_id", "f MATCH :match_q"]
                    params: dict = {"user_id": user_id, "match_q": match_q, "limit": limit, "offset": offset}

                    # Apply the same scope as 'base' did (status/box/tag/domains/date/pinned) using SQL equivalents.
                    # For correctness, reuse the ORM-filtered candidate set by selecting IDs from base.
                    base_ids_stmt = base.with_only_columns(Note.id).order_by(None)
                    base_ids = (await s.execute(base_ids_stmt)).scalars().all()
                    if not base_ids:
                        return NotesPage(items=[], total=0, offset=offset, limit=limit)

                    # Chunk IDs to avoid SQLite parameter limits (999 by default).
                    # We take the first few thousand safely; for MVP this is sufficient.
                    # If you expect massive datasets, we'll switch to a temp table.
                    MAX_IDS = 900
                    base_ids = list(base_ids)
                    # Count must respect all ids; do it in chunks.
                    total = 0
                    ordered_ids: list[int] = []

                    for i in range(0, len(base_ids), MAX_IDS):
                        chunk = base_ids[i:i + MAX_IDS]
                        id_params = {f"id_{i + j}": int(v) for j, v in enumerate(chunk)}
                        in_list = ", ".join([f":id_{i + j}" for j in range(len(chunk))])

                        count_stmt = text(
                            f"""SELECT count(*) AS cnt
                            FROM notes n
                            JOIN notes_fts f ON f.rowid = n.id
                            WHERE n.id IN ({in_list}) AND n.user_id = :user_id AND f MATCH :match_q
                            """
                        )
                        total += int((await s.execute(count_stmt, {**params, **id_params})).scalar_one())

                        # Only collect ordered ids from the chunk range that intersects requested page.
                        # For MVP: we collect full ordered ids for each chunk and paginate after merge.
                        ids_stmt = text(
                            f"""SELECT n.id
                            FROM notes n
                            JOIN notes_fts f ON f.rowid = n.id
                            WHERE n.id IN ({in_list}) AND n.user_id = :user_id AND f MATCH :match_q
                            ORDER BY bm25(f) ASC, n.created_at DESC, n.id DESC
                            """
                        )
                        rows = (await s.execute(ids_stmt, {**params, **id_params})).all()
                        ordered_ids.extend([int(r[0]) for r in rows])

                    # Global pagination on merged ordered ids
                    page_ids = ordered_ids[offset: offset + limit]
                    if not page_ids:
                        return NotesPage(items=[], total=total, offset=offset, limit=limit)

                    notes_stmt = (
                        select(Note)
                        .options(selectinload(Note.tags))
                        .where(Note.id.in_(page_ids))
                    )
                    loaded = list((await s.execute(notes_stmt)).scalars().all())
                    by_id = {n.id: n for n in loaded}
                    ordered_notes = [by_id[i] for i in page_ids if i in by_id]
                    return NotesPage(items=[note_to_out(n) for n in ordered_notes], total=total, offset=offset, limit=limit)

                except Exception:
                    # FTS missing or query failed — fallback to substring search (legacy)
                    q_l = q_raw.lower()
                    like = f"%{q_l}%"
                    base = base.where(func.lower(Note.text).like(like))

        # Default branch (no q or fallback)
        q_stmt = base.order_by(Note.created_at.desc())

        total = int((await s.execute(select(func.count()).select_from(q_stmt.subquery()))).scalar_one())
        items = list((await s.execute(q_stmt.limit(limit).offset(offset))).scalars().all())
        return NotesPage(items=[note_to_out(n) for n in items], total=total, offset=offset, limit=limit)

async def bulk_archive_notes(user_id: int, note_ids: list[int]) -> int:
    ids = [int(x) for x in note_ids if int(x) > 0]
    ids = list(dict.fromkeys(ids))  # de-dup, stable
    if not ids:
        return 0
    async with SessionLocal() as s:
        res = await s.execute(
            update(Note)
            .where(Note.user_id == user_id, Note.id.in_(ids))
            .values(status="archived")
        )
        await s.commit()
        return int(getattr(res, "rowcount", 0) or 0)

async def bulk_add_tag(user_id: int, note_ids: list[int], tag_name: str) -> int:
    name = (tag_name or "").strip()
    if not name:
        raise ValueError("empty tag")
    if not name.startswith("#"):
        name = "#" + name
    if len(name) > 32:
        raise ValueError("tag too long")

    ids = [int(x) for x in note_ids if int(x) > 0]
    ids = list(dict.fromkeys(ids))
    if not ids:
        return 0

    async with SessionLocal() as s:
        tag = await _get_or_create_tag(s, user_id, name)
        res = await s.execute(
            select(Note)
            .where(Note.user_id == user_id, Note.id.in_(ids))
            .options(selectinload(Note.tags))
        )
        notes = list(res.scalars().all())
        updated = 0
        for n in notes:
            if all(t.id != tag.id for t in n.tags):
                n.tags.append(tag)
                updated += 1
        await s.commit()
        return updated
