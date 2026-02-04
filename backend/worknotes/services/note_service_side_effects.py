from sqlalchemy import select
from sqlalchemy.orm import selectinload

from worknotes.db.models import Note
from worknotes.db.session import SessionLocal
from worknotes.services.note_service_rules import (
    _apply_auto_rules_to_note,
    _apply_file_kind_rule,
    _domain_suggestion,
    _get_or_create_tag,
)

ACTIVE_STATUSES = ("active", "processing")


async def apply_matching_for_note(note_id: int) -> dict:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.id == note_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one_or_none()
        if not note:
            raise ValueError("NOTE_NOT_FOUND")

        user_id = note.user_id
        await _apply_file_kind_rule(s, user_id, note)
        if note.status not in ACTIVE_STATUSES:
            await s.commit()
            await s.refresh(note)
            return {
                "note_id": note.id,
                "status": note.status,
                "applied_tags": [],
                "matched_domain": None,
                "match_mode": None,
            }

        dom_mode, dom_tag, dom_domain = await _domain_suggestion(user_id, note)
        applied_tags: list[str] = []
        if dom_mode == "auto" and dom_tag:
            tag = await _get_or_create_tag(s, user_id, dom_tag)
            if all(t.id != tag.id for t in note.tags):
                note.tags.append(tag)
                applied_tags.append(tag.name)

        sys_tag = await _apply_auto_rules_to_note(user_id, note)
        if sys_tag:
            tag = await _get_or_create_tag(s, user_id, sys_tag)
            if all(t.id != tag.id for t in note.tags):
                note.tags.append(tag)
                applied_tags.append(tag.name)

        await s.commit()
        await s.refresh(note)
        return {
            "note_id": note.id,
            "status": note.status,
            "applied_tags": applied_tags,
            "matched_domain": dom_domain,
            "match_mode": dom_mode,
        }
