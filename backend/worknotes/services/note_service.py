import re
from datetime import date, datetime, time, timedelta
from sqlalchemy import select, func, delete, update, or_, cast, String, text, table, column, case
from sqlalchemy.orm import selectinload

from worknotes.db.models import Note, Tag, note_tags
from worknotes.db.session import SessionLocal
from worknotes.schemas import BoxesSummary, NotesPage
from worknotes.services.note_service_rules import (
    SYSTEM_TAGS,
    BOX_TO_SYS_TAG,
    _first_url,
    _get_or_create_tag,
)
from worknotes.services.note_service_crud import (
    create_note,
    add_tag_to_note,
    remove_tag_from_note,
    move_note_to_folder,
    replace_note_tags,
    toggle_pin,
    archive_note,
    unarchive_note,
    delete_note,
    restore_note,
    purge_deleted,
    delete_all_user_data,
)
from worknotes.services.note_service_side_effects import apply_matching_for_note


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

ACTIVE_STATUSES = ("active", "processing")

def _preview(text: str | None, limit: int = 520) -> str:
    if not text:
        return ""
    t = text.strip()
    return t if len(t) <= limit else t[:limit].rstrip() + "…"

def _active_filter():
    return Note.status.in_(ACTIVE_STATUSES)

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

def note_to_out(note: Note, suggested_tag: str | None = None, suggested_domain: str | None = None):
    from worknotes.schemas import NoteOut
    content_status = None
    if note.file_id and note.type in {"document", "audio", "video", "photo", "voice"}:
        if note.status == "processing":
            content_status = "processing"
        else:
            content_status = "ready" if (note.text or "").strip() else None
    return NoteOut(
        id=note.id,
        type=note.type,  # type: ignore
        text_preview=_preview(note.text),
        url=_first_url(note.text),
        file_name=note.file_name,
        mime=note.mime,
        created_at=note.created_at.isoformat(),
        is_pinned=bool(note.is_pinned),
        status=note.status,
        tags=[t.name for t in (note.tags or [])],
        suggested_tag=suggested_tag,
        suggested_domain=suggested_domain,
        folder_id=getattr(note, "folder_id", None),
        content_status=content_status,
    )

async def boxes_summary(user_id: int) -> BoxesSummary:
    async with SessionLocal() as s:
        inbox_expr = func.sum(
            case(
                (Note.status.in_(ACTIVE_STATUSES), case((~Note.tags.any(), 1), else_=0)),
                else_=0,
            )
        )
        archived_expr = func.sum(case((Note.status == "archived", 1), else_=0))
        deleted_expr = func.sum(case((Note.status == "deleted", 1), else_=0))

        base_counts = await s.execute(
            select(
                inbox_expr.label("inbox"),
                archived_expr.label("archived"),
                deleted_expr.label("deleted"),
            ).where(Note.user_id == user_id)
        )
        row = base_counts.first()
        inbox = int(row.inbox or 0)
        archived = int(row.archived or 0)
        deleted = int(row.deleted or 0)

        sys_tags = ["#video", "#audio", "#photo", "#doc", "#linkfile"]
        tag_rows = await s.execute(
            select(Tag.name, func.count(func.distinct(Note.id)))
            .select_from(Note)
            .join(note_tags, note_tags.c.note_id == Note.id)
            .join(Tag, Tag.id == note_tags.c.tag_id)
            .where(Note.user_id == user_id, _active_filter(), Tag.name.in_(sys_tags))
            .group_by(Tag.name)
        )
        tag_counts = {name: 0 for name in sys_tags}
        for name, cnt in tag_rows.all():
            tag_counts[str(name)] = int(cnt or 0)

        video = tag_counts["#video"]
        audio = tag_counts["#audio"]
        photo = tag_counts["#photo"]
        doc = tag_counts["#doc"]
        linkfile = tag_counts["#linkfile"]

        return BoxesSummary(
            inbox=inbox, video=video, audio=audio, photo=photo, doc=doc, linkfile=linkfile, archived=archived, deleted=deleted
        )

async def list_notes_by_box(user_id: int, box: str, limit: int, offset: int) -> NotesPage:
    limit = max(1, min(limit, 50))
    offset = max(0, offset)

    async with SessionLocal() as s:
        base = select(Note).options(selectinload(Note.tags)).where(Note.user_id == user_id)

        if box == "inbox":
            filt = _active_filter() & (~Note.tags.any())
            q = base.where(filt).order_by(Note.created_at.desc())
        elif box in BOX_TO_SYS_TAG:
            tag_name = BOX_TO_SYS_TAG[box]
            q = base.where(_active_filter(), Note.tags.any(Tag.name == tag_name)).order_by(Note.created_at.desc())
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
                _active_filter(),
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
    folder_id: int | None = None,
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

    filters: list = [Note.user_id == user_id]

    # status mapping (priority)
    if status_l:
        if status_l in ("all",):
            # Global scope: do not constrain by Note.status and do not apply "inbox" rules.
            pass
        elif status_l == "inbox":
            filters.extend([_active_filter(), ~Note.tags.any()])
        elif status_l == "active":
            filters.append(_active_filter())
        elif status_l in ("archived", "deleted"):
            filters.append(Note.status == status_l)
        else:
            raise ValueError("invalid status")
    else:
        # box mapping (legacy)
        if box_l in ("all",):
            # Global scope for /box/all
            pass
        elif box_l in ("inbox", "active"):
            filters.extend([_active_filter(), ~Note.tags.any()])
        elif box_l in SYSTEM_TAGS:
            tag_name_sys = SYSTEM_TAGS[box_l]
            filters.extend([_active_filter(), Note.tags.any(Tag.name == tag_name_sys)])
        elif box_l == "archived":
            filters.append(Note.status == "archived")
        elif box_l == "deleted":
            filters.append(Note.status == "deleted")
        else:
            filters.extend([_active_filter(), ~Note.tags.any()])

    # tags filter (ANY)
    if tag_names:
        filters.append(or_(*[Note.tags.any(Tag.name == t) for t in tag_names]))

    # domains filter (substring match in text)
    if domain_list:
        conds = []
        for d in domain_list:
            like = f"%{d}%"
            conds.append(func.lower(Note.text).like(like))
        filters.append(or_(*conds))

    # folder filter
    if folder_id is not None:
        if int(folder_id) == 0:
            filters.append(Note.folder_id.is_(None))
        elif int(folder_id) > 0:
            filters.append(Note.folder_id == int(folder_id))
        else:
            raise ValueError("invalid folder_id")

    # date range
    if created_from is not None:
        filters.append(Note.created_at >= _date_from(created_from))
    if created_to is not None:
        filters.append(Note.created_at < _date_to_exclusive(created_to))

    # pinned filter (robust for sqlite: bool/int/text)
    if pinned is not None:
        v = func.lower(cast(Note.is_pinned, String))
        if pinned:
            filters.append(
                or_(
                    Note.is_pinned.is_(True),
                    Note.is_pinned == 1,
                    v.in_(["true", "1", "t", "yes", "y", "on"]),
                )
            )
        else:
            filters.append(
                or_(
                    Note.is_pinned.is_(False),
                    Note.is_pinned == 0,
                    Note.is_pinned.is_(None),
                    v.in_(["false", "0", "f", "no", "n", "off", ""]),
                )
            )

    async with SessionLocal() as s:
        # ---------------------------------
        # q-search: FTS5 MATCH + bm25
        # ---------------------------------
        if q_raw:
            match_q = build_fts5_match_query(q_raw)
            if match_q:
                try:
                    fts = table("notes_fts", column("rowid"))
                    fts_match = text("notes_fts MATCH :match_q")

                    count_stmt = (
                        select(func.count())
                        .select_from(Note)
                        .join(fts, fts.c.rowid == Note.id)
                        .where(*filters)
                        .where(fts_match)
                    )
                    total = int((await s.execute(count_stmt, {"match_q": match_q})).scalar_one())
                    if not total:
                        return NotesPage(items=[], total=0, offset=offset, limit=limit)

                    ids_stmt = (
                        select(Note.id)
                        .select_from(Note)
                        .join(fts, fts.c.rowid == Note.id)
                        .where(*filters)
                        .where(fts_match)
                        .order_by(func.bm25(fts), Note.created_at.desc(), Note.id.desc())
                        .limit(limit)
                        .offset(offset)
                    )
                    page_ids = list((await s.execute(ids_stmt, {"match_q": match_q})).scalars().all())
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
                    # FTS missing or query failed - fallback to substring search (legacy)
                    q_l = q_raw.lower()
                    like = f"%{q_l}%"
                    filters.append(func.lower(Note.text).like(like))

        # Default branch (no q or fallback)
        base = select(Note).options(selectinload(Note.tags)).where(*filters)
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


async def bulk_remove_tag(user_id: int, note_ids: list[int], tag_name: str) -> int:
    name = (tag_name or "").strip()
    if not name:
        raise ValueError("empty tag")
    if not name.startswith("#"):
        name = "#" + name

    ids = [int(x) for x in note_ids if int(x) > 0]
    ids = list(dict.fromkeys(ids))
    if not ids:
        return 0

    async with SessionLocal() as s:
        tag_res = await s.execute(select(Tag).where(Tag.user_id == user_id, Tag.name == name))
        tag = tag_res.scalar_one_or_none()
        if not tag:
            return 0

        res = await s.execute(
            select(Note)
            .where(Note.user_id == user_id, Note.id.in_(ids))
            .options(selectinload(Note.tags))
        )
        notes = list(res.scalars().all())
        updated = 0
        for n in notes:
            if any(t.id == tag.id for t in n.tags):
                n.tags = [t for t in n.tags if t.id != tag.id]
                updated += 1
        await s.commit()
        return updated
