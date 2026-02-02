from __future__ import annotations

import asyncio
import os
from typing import TYPE_CHECKING

from worknotes.core.settings import settings
from worknotes.db.init_db import init_db
from worknotes.services.user_service import get_or_create_user_by_tg
from worknotes.services.note_service import create_note
from worknotes.integrations.telegram_bot.batch_service import BatchImportService

if TYPE_CHECKING:
    from aiogram.types import Message

batch_service: BatchImportService | None = None

def build_start_kb() -> InlineKeyboardMarkup:
    from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo

    url = os.getenv("MINIAPP_URL", settings.miniapp_url) or ""
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="Открыть приложение", web_app=WebAppInfo(url=url))],
    ])

async def on_start(message: Message):
    kb = build_start_kb()
    await message.answer(
        "WorkNotes\n\n"
        "1) Перешлите сюда сообщение / ссылку / файл — я сохраню как заметку.\n"
        "2) Нажмите «Открыть приложение» и разберите инбокс (без тегов).\n\n"
        "Авторазбор по типам настраивается в Mini App (Настройки → Авторазбор).",
        reply_markup=kb,
    )

def _extract(message: Message):
    caption = message.caption or ""
    if message.text:
        return "text", message.text, None, None, None
    if message.photo:
        photo = message.photo[-1]
        return "photo", caption or "", photo.file_id, None, getattr(photo, "mime_type", None)
    if message.document:
        doc = message.document
        return "document", caption or (doc.file_name or ""), doc.file_id, doc.file_name, getattr(doc, "mime_type", None)
    if message.audio:
        audio = message.audio
        file_name = getattr(audio, "file_name", None)
        text = caption or file_name or (getattr(audio, "title", None) or "")
        return "audio", text, audio.file_id, file_name, getattr(audio, "mime_type", None)
    if message.voice:
        voice = message.voice
        return "voice", caption or "", voice.file_id, None, getattr(voice, "mime_type", None)
    if message.video:
        video = message.video
        return "video", caption, video.file_id, None, getattr(video, "mime_type", None)
    return "text", caption, None, None, None

def _file_payload(message: Message):
    mtype, text, file_id, file_name, mime = _extract(message)
    if not file_id:
        return None
    return {
        "type": mtype,
        "text": text,
        "file_id": file_id,
        "file_name": file_name,
        "mime": mime,
    }

async def _create_note_from_file(user_id: int, payload: dict):
    await create_note(
        user_id,
        payload.get("type") or "document",
        payload.get("text"),
        payload.get("file_id"),
        file_name=payload.get("file_name"),
        mime=payload.get("mime"),
    )

async def on_webapp_data(message: Message):
    if message.from_user is None:
        return
    if not message.web_app_data or not message.web_app_data.data:
        return
    data_raw = message.web_app_data.data
    try:
        import json
        data = json.loads(data_raw)
    except Exception:
        await message.answer("Некорректные данные из WebApp.")
        return

    action = (data or {}).get("action")
    if action != "start_upload_session":
        return
    if batch_service is None:
        await message.answer("Импорт временно недоступен.")
        return

    tg_user_id = int(message.from_user.id)
    await batch_service.start_upload_session(tg_user_id)

async def on_any_message(message: Message):
    if message.from_user is None:
        return
    tg_user_id = int(message.from_user.id)
    locale = message.from_user.language_code or "ru"
    user = await get_or_create_user_by_tg(tg_user_id, locale)

    if batch_service is not None and batch_service.is_active(tg_user_id):
        payload = _file_payload(message)
        if payload is None:
            await message.answer("Пожалуйста, отправьте файл.")
            return
        await batch_service.handle_file(
            tg_user_id,
            payload,
            media_group_id=getattr(message, "media_group_id", None),
        )
        return

    mtype, text, file_id, file_name, mime = _extract(message)
    await create_note(user.id, mtype, text, file_id, file_name=file_name, mime=mime)

    await message.answer("Сохранено. Откройте приложение и разберите инбокс.", reply_markup=build_start_kb())

async def main():
    await init_db()
    token = os.getenv("BOT_TOKEN", settings.bot_token)
    if not token:
        raise RuntimeError("BOT_TOKEN is required")
    from aiogram import Bot, Dispatcher, F
    from aiogram.filters import CommandStart

    bot = Bot(token=token)
    dp = Dispatcher()

    global batch_service
    batch_service = BatchImportService(
        send_message=lambda user_id, text: bot.send_message(user_id, text),
        create_note_from_file=_create_note_from_file,
        max_batch=getattr(settings, "tg_batch_max_files", 30),
        batch_window_seconds=getattr(settings, "tg_batch_window_seconds", 4),
        media_group_window_seconds=getattr(settings, "tg_batch_media_window_seconds", 2),
    )

    dp.message.register(on_start, CommandStart())
    dp.message.register(on_webapp_data, F.web_app_data)
    dp.message.register(on_any_message, F.text | F.photo | F.document | F.voice | F.video | F.audio)

    await dp.start_polling(bot)

if __name__ == "__main__":
    asyncio.run(main())
