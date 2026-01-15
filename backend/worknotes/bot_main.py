import asyncio
import os
from aiogram import Bot, Dispatcher, F
from aiogram.types import Message, InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo
from aiogram.filters import CommandStart

from worknotes.core.settings import settings
from worknotes.db.init_db import init_db
from worknotes.services.user_service import get_or_create_user_by_tg
from worknotes.services.note_service import create_note

def build_start_kb() -> InlineKeyboardMarkup:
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
    if message.video:
        return "video", message.caption, message.video.file_id, getattr(message.video, "file_name", None), message.video.mime_type
    if message.audio:
        return "audio", message.caption or message.audio.file_name, message.audio.file_id, message.audio.file_name, message.audio.mime_type
    if message.photo:
        return "photo", message.caption, message.photo[-1].file_id, None, None
    if message.document:
        return "document", message.caption or message.document.file_name, message.document.file_id, message.document.file_name, message.document.mime_type
    if message.voice:
        return "voice", message.caption, message.voice.file_id, getattr(message.voice, "file_name", None), message.voice.mime_type
    return "text", message.text or message.caption, None, None, None

async def on_any_message(message: Message):
    if message.from_user is None:
        return
    tg_user_id = int(message.from_user.id)
    locale = message.from_user.language_code or "ru"
    user = await get_or_create_user_by_tg(tg_user_id, locale)

    mtype, text, file_id, file_name, mime = _extract(message)
    await create_note(user.id, mtype, text, file_id, file_name=file_name, mime=mime)

    await message.answer("Сохранено. Откройте приложение и разберите инбокс.", reply_markup=build_start_kb())

async def main():
    await init_db()
    token = os.getenv("BOT_TOKEN", settings.bot_token)
    if not token:
        raise RuntimeError("BOT_TOKEN is required")
    bot = Bot(token=token)
    dp = Dispatcher()

    dp.message.register(on_start, CommandStart())
    dp.message.register(on_any_message, F.text | F.photo | F.document | F.voice | F.video | F.audio)

    await dp.start_polling(bot)

if __name__ == "__main__":
    asyncio.run(main())
