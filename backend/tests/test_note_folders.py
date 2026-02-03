import pytest
from sqlalchemy import select

from worknotes.db.models import Folder, Note
from worknotes.db.session import SessionLocal
from worknotes.services.note_folder_service import create_folder
from worknotes.services.note_service import create_note
from worknotes.services.user_service import get_or_create_user_by_tg


@pytest.mark.asyncio
async def test_auto_assign_folder_by_domain(app):
    user = await get_or_create_user_by_tg(2001, "ru")
    folder = await create_folder(user.id, "Videos", "domain", "youtube.com")

    note = await create_note(
        user_id=user.id,
        message_type="text",
        text="https://youtube.com/watch?v=abc",
        file_id=None,
        file_name=None,
        mime=None,
    )

    assert note.folder_id == folder.id


@pytest.mark.asyncio
async def test_folder_conflict_uses_first_created(app):
    user = await get_or_create_user_by_tg(2002, "ru")
    folder_a = await create_folder(user.id, "A", "mime", "application/pdf")
    folder_b = await create_folder(user.id, "B", "mime", "application/pdf")

    async with SessionLocal() as s:
        res = await s.execute(select(Folder).where(Folder.id == folder_a.id))
        row = res.scalar_one()
        row.created_at = row.created_at.replace(year=2000)
        await s.commit()

    note = await create_note(
        user_id=user.id,
        message_type="document",
        text=None,
        file_id=None,
        file_name=None,
        mime="application/pdf",
    )

    assert note.folder_id == folder_a.id


@pytest.mark.asyncio
async def test_move_to_folder_records_observed_pattern(app):
    user = await get_or_create_user_by_tg(2003, "ru")
    folder = await create_folder(user.id, "Docs", "file_ext", ".pdf")

    note = await create_note(
        user_id=user.id,
        message_type="document",
        text=None,
        file_id=None,
        file_name="report.PDF",
        mime="application/pdf",
    )

    from worknotes.services.note_service import move_note_to_folder
    from worknotes.db.models import ObservedPattern

    await move_note_to_folder(user.id, note.id, folder.id)

    async with SessionLocal() as s:
        res = await s.execute(select(ObservedPattern).where(ObservedPattern.user_id == user.id))
        row = res.scalar_one()
        assert row.action == "move_to_folder"
        assert row.target_id == str(folder.id)
        assert row.file_kind == ".pdf"
