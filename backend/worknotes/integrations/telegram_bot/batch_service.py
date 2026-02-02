from __future__ import annotations

import asyncio
from collections import defaultdict
from typing import Awaitable, Callable, Dict, List, Optional

FilePayload = Dict[str, str | None]


class BatchImportService:
    def __init__(
        self,
        *,
        send_message: Callable[[int, str], Awaitable[None]],
        create_note_from_file: Callable[[int, FilePayload], Awaitable[None]],
        max_batch: int = 30,
        batch_window_seconds: int = 4,
        media_group_window_seconds: int = 2,
        loop: asyncio.AbstractEventLoop | None = None,
    ) -> None:
        self.send_message = send_message
        self.create_note_from_file = create_note_from_file
        self.max_batch = int(max_batch)
        self.batch_window_seconds = int(batch_window_seconds)
        self.media_group_window_seconds = int(media_group_window_seconds)
        self.loop = loop or asyncio.get_event_loop()

        self.batches: dict[int, list[FilePayload]] = defaultdict(list)
        self.timers: dict[int, asyncio.Handle] = {}
        self.active_flags: dict[int, bool] = {}
        self.media_groups: dict[str, list[FilePayload]] = defaultdict(list)
        self.media_timers: dict[str, asyncio.Handle] = {}
        self.seen_file_ids: dict[int, set[str]] = defaultdict(set)

    async def start_upload_session(self, user_id: int) -> None:
        self.active_flags[user_id] = True
        self.batches[user_id] = []
        self.seen_file_ids[user_id] = set()
        await self.send_message(
            user_id,
            "📎 Отправьте или пересылайте до 30 файлов. Я приму их все.",
        )

    def is_active(self, user_id: int) -> bool:
        return bool(self.active_flags.get(user_id))

    async def handle_file(
        self,
        user_id: int,
        file: FilePayload,
        *,
        media_group_id: Optional[str] = None,
    ) -> bool:
        if not self.active_flags.get(user_id):
            return False

        fid = (file.get("file_id") or "").strip()
        if fid:
            if fid in self.seen_file_ids[user_id]:
                return True
            self.seen_file_ids[user_id].add(fid)

        if media_group_id:
            group = self.media_groups[media_group_id]
            group.append(file)

            if len(group) > self.max_batch:
                await self._reject_too_many(user_id)
                self.media_groups.pop(media_group_id, None)
                self._clear_media_timer(media_group_id)
                self._cleanup_user(user_id)
                return True

            self._schedule_media_flush(media_group_id, user_id)
            return True

        self.batches[user_id].append(file)
        if len(self.batches[user_id]) > self.max_batch:
            await self._reject_too_many(user_id)
            self.batches[user_id] = []
            self._cleanup_user(user_id)
            return True

        self._schedule_user_flush(user_id)
        return True

    async def _reject_too_many(self, user_id: int) -> None:
        await self.send_message(user_id, "🚫 Слишком много файлов. Максимум 30.")

    def _schedule_user_flush(self, user_id: int) -> None:
        self._clear_user_timer(user_id)
        self.timers[user_id] = self.loop.call_later(
            self.batch_window_seconds,
            lambda: asyncio.create_task(self._flush_user(user_id)),
        )

    def _schedule_media_flush(self, media_group_id: str, user_id: int) -> None:
        self._clear_media_timer(media_group_id)
        self.media_timers[media_group_id] = self.loop.call_later(
            self.media_group_window_seconds,
            lambda: asyncio.create_task(self._flush_media_group(media_group_id, user_id)),
        )

    async def _flush_user(self, user_id: int) -> None:
        files = self.batches.pop(user_id, [])
        await self._flush_batch(user_id, files)
        self._cleanup_user(user_id)

    async def _flush_media_group(self, media_group_id: str, user_id: int) -> None:
        files = self.media_groups.pop(media_group_id, [])
        await self._flush_batch(user_id, files)
        self._clear_media_timer(media_group_id)
        self._cleanup_user(user_id)

    async def _flush_batch(self, user_id: int, files: List[FilePayload]) -> None:
        if not files:
            await self.send_message(user_id, "⚠️ Не получено ни одного файла.")
            return
        for f in files:
            await self.create_note_from_file(user_id, f)
        await self.send_message(
            user_id,
            f"✅ Получено {len(files)} файлов. Обработка началась.",
        )

    def _clear_user_timer(self, user_id: int) -> None:
        timer = self.timers.pop(user_id, None)
        if timer:
            timer.cancel()

    def _clear_media_timer(self, media_group_id: str) -> None:
        timer = self.media_timers.pop(media_group_id, None)
        if timer:
            timer.cancel()

    def _cleanup_user(self, user_id: int) -> None:
        self._clear_user_timer(user_id)
        self.active_flags.pop(user_id, None)
        self.seen_file_ids.pop(user_id, None)
        self.batches.pop(user_id, None)
