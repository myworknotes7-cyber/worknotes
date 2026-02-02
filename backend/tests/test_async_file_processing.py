import importlib
import os
from pathlib import Path

import pytest
from sqlalchemy import select

from tests.helpers.common import dev_auth_headers
from worknotes.db.models import User, Note
from worknotes.db.session import SessionLocal


async def _user_id_from_tg(tg_user_id: int) -> int:
    async with SessionLocal() as s:
        res = await s.execute(select(User.id).where(User.tg_user_id == tg_user_id))
        return int(res.scalar_one())


def _reload_processing_modules():
    os.environ["TG_MOCK_DIR"] = str(Path(__file__).resolve().parents[1] / "data" / "tg_mock")
    import worknotes.core.settings as settings_module
    import worknotes.celery_app as celery_app_module
    import worknotes.tasks.file_processing as file_processing_module
    import worknotes.services.note_service as note_service_module

    importlib.reload(settings_module)
    importlib.reload(celery_app_module)
    importlib.reload(file_processing_module)
    importlib.reload(note_service_module)
    return note_service_module


@pytest.mark.asyncio
async def test_file_note_marked_processing_when_skipped(async_client):
    tg_user_id = 991100001
    await dev_auth_headers(async_client, tg_user_id=tg_user_id)

    os.environ["CELERY_SKIP_PROCESSING"] = "1"
    os.environ["CELERY_ALWAYS_EAGER"] = "1"
    note_service = _reload_processing_modules()

    user_id = await _user_id_from_tg(tg_user_id)
    note = await note_service.create_note(
        user_id,
        "document",
        None,
        "tg_txt_1",
        file_name="small.md",
        mime="text/markdown",
    )
    assert note.status == "processing"


@pytest.mark.asyncio
async def test_file_note_processed_when_eager(async_client):
    tg_user_id = 991100002
    await dev_auth_headers(async_client, tg_user_id=tg_user_id)

    os.environ["CELERY_SKIP_PROCESSING"] = "0"
    os.environ["CELERY_ALWAYS_EAGER"] = "1"
    note_service = _reload_processing_modules()

    user_id = await _user_id_from_tg(tg_user_id)
    note = await note_service.create_note(
        user_id,
        "document",
        None,
        "tg_txt_1",
        file_name="small.md",
        mime="text/markdown",
    )
    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.id == note.id))
        saved = res.scalar_one()
        assert saved.status == "active"
        assert "Small markdown fixture" in (saved.text or "")
