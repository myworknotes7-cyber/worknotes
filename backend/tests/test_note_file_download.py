import pytest
from sqlalchemy import select

from tests.helpers.common import dev_auth_headers
from worknotes.db.models import User, Note
from worknotes.db.session import SessionLocal


@pytest.mark.asyncio
async def test_note_file_download_mock(async_client):
    tg_user_id = 992200001
    headers = await dev_auth_headers(async_client, tg_user_id=tg_user_id)

    async with SessionLocal() as s:
        res = await s.execute(select(User).where(User.tg_user_id == tg_user_id))
        user = res.scalar_one()
        note = Note(
            user_id=user.id,
            type="document",
            text=None,
            file_id="tg_txt_1",
            file_name="small.md",
            mime="text/markdown",
            status="active",
        )
        s.add(note)
        await s.commit()
        await s.refresh(note)

    resp = await async_client.get(f"/api/files/{note.id}/download", headers=headers)
    assert resp.status_code == 200, resp.text
    assert "Small markdown fixture" in resp.text
