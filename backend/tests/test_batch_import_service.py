import asyncio

import pytest

from worknotes.integrations.telegram_bot.batch_service import BatchImportService


@pytest.mark.asyncio
async def test_batch_flushes_and_clears_session():
    messages: list[str] = []
    notes: list[dict] = []

    async def send_message(user_id: int, text: str):
        messages.append(text)

    async def create_note_from_file(user_id: int, payload: dict):
        notes.append(payload)

    service = BatchImportService(
        send_message=send_message,
        create_note_from_file=create_note_from_file,
        batch_window_seconds=0,
        media_group_window_seconds=0,
    )

    await service.start_upload_session(100)
    await service.handle_file(100, {"file_id": "file-1", "type": "document"})
    await asyncio.sleep(0.01)

    assert len(notes) == 1
    assert any("Получено 1" in msg for msg in messages)
    assert not service.is_active(100)


@pytest.mark.asyncio
async def test_batch_deduplicates_file_ids():
    notes: list[dict] = []

    async def send_message(user_id: int, text: str):
        return None

    async def create_note_from_file(user_id: int, payload: dict):
        notes.append(payload)

    service = BatchImportService(
        send_message=send_message,
        create_note_from_file=create_note_from_file,
        batch_window_seconds=0,
        media_group_window_seconds=0,
    )

    await service.start_upload_session(200)
    await service.handle_file(200, {"file_id": "dup", "type": "document"})
    await service.handle_file(200, {"file_id": "dup", "type": "document"})
    await asyncio.sleep(0.01)

    assert len(notes) == 1


@pytest.mark.asyncio
async def test_media_group_aggregates_with_timer():
    notes: list[dict] = []

    async def send_message(user_id: int, text: str):
        return None

    async def create_note_from_file(user_id: int, payload: dict):
        notes.append(payload)

    service = BatchImportService(
        send_message=send_message,
        create_note_from_file=create_note_from_file,
        batch_window_seconds=10,
        media_group_window_seconds=0,
    )

    await service.start_upload_session(300)
    await service.handle_file(300, {"file_id": "a", "type": "photo"}, media_group_id="grp1")
    await service.handle_file(300, {"file_id": "b", "type": "photo"}, media_group_id="grp1")
    await asyncio.sleep(0.01)

    assert len(notes) == 2
