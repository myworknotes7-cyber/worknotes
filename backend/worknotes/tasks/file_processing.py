import asyncio
import logging

from sqlalchemy import select

from worknotes.celery_app import celery_app
from worknotes.core.settings import settings
from worknotes.db.models import Note
from worknotes.db.session import SessionLocal
from worknotes.services.file_source import build_file_source, FileSourceError
from worknotes.services.note_folder_service import apply_folder_match

logger = logging.getLogger(__name__)


async def _load_text_from_file(file_id: str, max_bytes: int) -> str | None:
    file_source = build_file_source()
    try:
        with file_source.open_stream(file_id) as stream:
            data = stream.read(max_bytes + 1)
    except FileSourceError:
        logger.warning("file source missing file_id=%s", file_id)
        return None
    except Exception:
        logger.exception("failed to read file for file_id=%s", file_id)
        return None

    if not data:
        return ""
    text = data.decode("utf-8", errors="replace")
    if len(data) > max_bytes:
        text = text.encode("utf-8")[:max_bytes].decode("utf-8", errors="ignore")
    return text


async def process_uploaded_file(note_id: int) -> None:
    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.id == note_id))
        note = res.scalar_one_or_none()
        if not note:
            return
        if note.status == "deleted":
            return
        if not note.file_id or not note.mime or not note.mime.startswith("text/"):
            if note.status == "processing":
                note.status = "active"
                await s.commit()
            return
        file_id = note.file_id

    text = await _load_text_from_file(file_id, int(settings.text_max_edit_bytes))
    async with SessionLocal() as s2:
        res2 = await s2.execute(select(Note).where(Note.id == note_id))
        note2 = res2.scalar_one_or_none()
        if not note2 or note2.status == "deleted":
            return
        if text is not None:
            note2.text = text
        if note2.status == "processing":
            note2.status = "active"
        await apply_folder_match(note2.user_id, note2)
        await s2.commit()


@celery_app.task(name="worknotes.process_uploaded_file")
def process_uploaded_file_task(note_id: int) -> None:
    asyncio.run(process_uploaded_file(note_id))


async def enqueue_file_processing(note_id: int) -> None:
    if settings.celery_skip_processing:
        return
    if settings.celery_always_eager or not (settings.celery_broker_url or "").strip():
        await process_uploaded_file(note_id)
        return
    try:
        process_uploaded_file_task.delay(note_id)
    except Exception:
        logger.exception("celery enqueue failed, running inline for note_id=%s", note_id)
        await process_uploaded_file(note_id)
