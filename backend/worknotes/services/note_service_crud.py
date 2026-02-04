import re
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from worknotes.db.models import Note
from worknotes.db.session import SessionLocal
from worknotes.services.note_folder_service import apply_folder_match, derive_file_kind_from_note
from worknotes.services.observed_patterns_service import record_observed_pattern
from worknotes.services.note_service_rules import (
    URL_RE,
    _apply_auto_rules_to_note,
    _apply_domain_rule_tag,
    _apply_file_kind_rule,
    _domain_suggestion,
    _get_or_create_tag,
)


def _infer_type(message_type: str, text: str | None) -> str:
    if message_type in {"photo", "document", "voice", "audio", "video"}:
        return message_type
    if text and URL_RE.search(text):
        return "link"
    return "text" if text else "other"


async def create_note(
    user_id: int,
    message_type: str,
    text: str | None,
    file_id: str | None,
    file_name: str | None = None,
    mime: str | None = None,
) -> Note:
    from worknotes.tasks.file_processing import enqueue_file_processing

    inferred_type = _infer_type(message_type, text)
    needs_processing = bool(
        file_id
        and mime
        and mime.startswith("text/")
        and inferred_type in {"document", "audio", "video", "photo", "voice"}
        and not (text or "").strip()
    )
    async with SessionLocal() as s:
        note = Note(
            user_id=user_id,
            type=inferred_type,
            text=text,
            file_id=file_id,
            file_name=file_name,
            mime=mime,
            status="processing" if needs_processing else "active",
        )
        s.add(note)
        await s.flush()

        # Observed-pattern rule can auto-move or delete notes by file kind
        await _apply_file_kind_rule(s, user_id, note)

        if note.status == "deleted":
            await s.commit()
            await s.refresh(note)
            return note

        await apply_folder_match(user_id, note)

        # domain auto-rule (РµСЃР»Рё РІРєР»СЋС‡РµРЅРѕ)
        await apply_folder_match(user_id, note)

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
        note_id = note.id

    if needs_processing and note.status == "processing":
        await enqueue_file_processing(note_id)
        async with SessionLocal() as s:
            res = await s.execute(
                select(Note)
                .where(Note.id == note_id, Note.user_id == user_id)
                .options(selectinload(Note.tags))
            )
            return res.scalar_one()

    return note


async def add_tag_to_note(user_id: int, note_id: int, tag_name: str) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.id == note_id, Note.user_id == user_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        tag = await _get_or_create_tag(s, user_id, tag_name)
        if all(t.id != tag.id for t in note.tags):
            note.tags.append(tag)
        await s.commit()


async def remove_tag_from_note(user_id: int, note_id: int, tag_name: str) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.id == note_id, Note.user_id == user_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.tags = [t for t in note.tags if t.name != tag_name]
        await s.commit()


async def move_note_to_folder(user_id: int, note_id: int, folder_id: int | None) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note).where(Note.id == note_id, Note.user_id == user_id)
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.folder_id = folder_id
        await s.commit()
    if folder_id is not None:
        file_kind = derive_file_kind_from_note(note)
        await record_observed_pattern(
            user_id,
            file_kind=file_kind,
            action="move_to_folder",
            target_id=str(folder_id),
        )


async def replace_note_tags(user_id: int, note_id: int, tag_names: list[str]) -> Note:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.id == note_id, Note.user_id == user_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.tags = [await _get_or_create_tag(s, user_id, name) for name in tag_names]
        await s.commit()
        await s.refresh(note)
        return note


async def toggle_pin(user_id: int, note_id: int) -> bool:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note).where(Note.id == note_id, Note.user_id == user_id)
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.is_pinned = not note.is_pinned
        await s.commit()
        return note.is_pinned


async def archive_note(user_id: int, note_id: int) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note).where(Note.id == note_id, Note.user_id == user_id)
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.status = "archived"
        await s.commit()


async def unarchive_note(user_id: int, note_id: int) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note).where(Note.id == note_id, Note.user_id == user_id)
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.status = "active"
        await s.commit()


async def delete_note(user_id: int, note_id: int) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note).where(Note.id == note_id, Note.user_id == user_id)
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.status = "deleted"
        await s.commit()


async def restore_note(user_id: int, note_id: int) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note).where(Note.id == note_id, Note.user_id == user_id)
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")
        note.status = "active"
        await s.commit()


async def purge_deleted(user_id: int) -> int:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note).where(Note.user_id == user_id, Note.status == "deleted")
        )
        deleted = res.scalars().all()
        count = len(deleted)
        for note in deleted:
            await s.delete(note)
        await s.commit()
        return count


async def delete_all_user_data(user_id: int) -> int:
    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.user_id == user_id))
        notes = res.scalars().all()
        count = len(notes)
        for note in notes:
            await s.delete(note)
        await s.commit()
        return count
