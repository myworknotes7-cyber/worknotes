import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from worknotes.db.models import Note, User
import worknotes.db.session as session_module
from worknotes.services.autosort_service import (
    create_autosort_plan,
    apply_autosort_plan,
    undo_autosort_run,
)
from worknotes.services.domain_service import create_rule as create_domain_rule


async def _create_user(tg_user_id: int) -> int:
    async with session_module.SessionLocal() as s:
        user = User(tg_user_id=tg_user_id, locale="ru")
        s.add(user)
        await s.commit()
        await s.refresh(user)
        return int(user.id)


async def _create_note(user_id: int, note_type: str, text: str) -> int:
    async with session_module.SessionLocal() as s:
        note = Note(user_id=user_id, type=note_type, text=text, status="active")
        s.add(note)
        await s.commit()
        await s.refresh(note)
        return int(note.id)


async def _note_state(user_id: int, note_id: int) -> dict:
    async with session_module.SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.user_id == user_id, Note.id == note_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one()
        return {
            "tags": [t.name for t in (note.tags or [])],
            "status": note.status,
            "domain": note.domain,
        }


@pytest_asyncio.fixture(autouse=True)
async def _dispose_engine():
    yield
    await session_module.engine.dispose()


@pytest.mark.asyncio
async def test_autosort_undo_restores_multiple_notes_atomically():
    user_id = await _create_user(990200001)
    await create_domain_rule(
        user_id=user_id,
        domain="youtube.com",
        mode="auto",
        tag_name="#video",
        include_subdomains=True,
        is_pinned=False,
    )

    note_ids = [
        await _create_note(user_id, "link", "https://youtube.com/watch?v=undo-multi-1"),
        await _create_note(user_id, "link", "https://youtube.com/watch?v=undo-multi-2"),
        await _create_note(user_id, "link", "https://youtube.com/watch?v=undo-multi-3"),
    ]

    plan = await create_autosort_plan(
        user_id=user_id,
        include_tagged=True,
        limit=None,
        include_ignored=False,
        offset=None,
    )
    plan_id = plan["plan_id"]

    apply_resp = await apply_autosort_plan(
        user_id=user_id,
        plan_id=plan_id,
        note_ids=note_ids,
        apply_needs_review=False,
    )
    run_id = apply_resp["run_id"]

    for note_id in note_ids:
        state = await _note_state(user_id, note_id)
        assert "#video" in state["tags"]
        assert state["status"] == "active"

    undo_resp = await undo_autosort_run(user_id, run_id)
    assert undo_resp["undone_count"] == len(note_ids)

    for note_id in note_ids:
        state = await _note_state(user_id, note_id)
        assert "#video" not in state["tags"]
        assert state["status"] == "active"
        assert state["domain"] is None
