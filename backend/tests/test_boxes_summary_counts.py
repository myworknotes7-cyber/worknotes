import pytest
from sqlalchemy import select

from tests.helpers.common import dev_auth_headers
from worknotes.db.models import Note, Tag, User
import worknotes.db.session as session_module


async def _seed_notes(user_id: int) -> None:
    async with session_module.SessionLocal() as s:
        tag_video = Tag(user_id=user_id, name="#video")
        tag_doc = Tag(user_id=user_id, name="#doc")
        s.add_all([tag_video, tag_doc])
        await s.flush()

        inbox_note = Note(user_id=user_id, type="text", text="inbox", status="active")
        video_note = Note(user_id=user_id, type="link", text="video", status="active")
        doc_note = Note(user_id=user_id, type="document", text="doc", status="active")
        archived_note = Note(user_id=user_id, type="text", text="archived", status="archived")
        deleted_note = Note(user_id=user_id, type="text", text="deleted", status="deleted")

        video_note.tags.append(tag_video)
        doc_note.tags.append(tag_doc)

        s.add_all([inbox_note, video_note, doc_note, archived_note, deleted_note])
        await s.commit()


@pytest.mark.asyncio
async def test_boxes_summary_counts(client):
    headers = await dev_auth_headers(client, tg_user_id=990300001)
    async with session_module.SessionLocal() as s:
        res = await s.execute(select(User.id).where(User.tg_user_id == 990300001))
        user_id = int(res.scalar_one())

    await _seed_notes(user_id)

    resp = await client.get("/api/boxes/summary", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["inbox"] == 1
    assert data["video"] == 1
    assert data["doc"] == 1
    assert data["archived"] == 1
    assert data["deleted"] == 1
