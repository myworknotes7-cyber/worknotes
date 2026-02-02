from __future__ import annotations

import asyncio
import logging
import time
import uuid
from collections import defaultdict
from typing import Awaitable, Callable, Dict, List, Optional

from worknotes.observability import log_kv, metrics

FilePayload = Dict[str, str | None]

logger = logging.getLogger(__name__)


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
        self.user_locks: dict[int, asyncio.Lock] = {}

    async def start_upload_session(self, user_id: int) -> None:
        self.active_flags[user_id] = True
        self.batches[user_id] = []
        self.seen_file_ids[user_id] = set()
        log_kv(logger, "tg_batch_session_start", user_id=user_id)
        await self.send_message(
            user_id,
            "📎 Отправьте или пересылайте до 30 файлов. Я приму их все.",
        )

    def is_active(self, user_id: int) -> bool:
        return bool(self.active_flags.get(user_id))

    def _get_lock(self, user_id: int) -> asyncio.Lock:
        lock = self.user_locks.get(user_id)
        if lock is None:
            lock = asyncio.Lock()
            self.user_locks[user_id] = lock
        return lock

    async def handle_file(
        self,
        user_id: int,
        file: FilePayload,
        *,
        media_group_id: Optional[str] = None,
    ) -> bool:
        async with self._get_lock(user_id):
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
                    log_kv(
                        logger,
                        "tg_batch_reject_limit",
                        user_id=user_id,
                        count=len(group),
                        max_batch=self.max_batch,
                        media_group_id=media_group_id,
                    )
                    metrics.increment("tg_batch_errors_total", reason="limit", source="telegram")
                    await self._reject_too_many(user_id)
                    self.media_groups.pop(media_group_id, None)
                    self._clear_media_timer(media_group_id)
                    self._cleanup_user(user_id)
                    return True

                self._schedule_media_flush(media_group_id, user_id)
                return True

            self.batches[user_id].append(file)
            if len(self.batches[user_id]) > self.max_batch:
                log_kv(
                    logger,
                    "tg_batch_reject_limit",
                    user_id=user_id,
                    count=len(self.batches[user_id]),
                    max_batch=self.max_batch,
                )
                metrics.increment("tg_batch_errors_total", reason="limit", source="telegram")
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
        async with self._get_lock(user_id):
            files = self.batches.pop(user_id, [])
            batch_id = uuid.uuid4().hex
            await self._flush_batch(user_id, files, batch_id=batch_id)
            self._cleanup_user(user_id)

    async def _flush_media_group(self, media_group_id: str, user_id: int) -> None:
        async with self._get_lock(user_id):
            files = self.media_groups.pop(media_group_id, [])
            batch_id = uuid.uuid4().hex
            await self._flush_batch(user_id, files, batch_id=batch_id, media_group_id=media_group_id)
            self._clear_media_timer(media_group_id)
            self._cleanup_user(user_id)
    async def _flush_batch(
        self,
        user_id: int,
        files: List[FilePayload],
        *,
        batch_id: str,
        media_group_id: str | None = None,
    ) -> None:
        start = time.monotonic()
        status = "success"
        error = None
        if not files:
            log_kv(
                logger,
                "tg_batch_empty",
                user_id=user_id,
                batch_id=batch_id,
                media_group_id=media_group_id,
            )
            await self.send_message(user_id, "?????? ???? ???????????????? ???? ???????????? ??????????.")
            return
        try:
            log_kv(
                logger,
                "tg_batch_start",
                user_id=user_id,
                batch_id=batch_id,
                count=len(files),
                media_group_id=media_group_id,
            )
            metrics.increment("tg_batch_total", source="telegram")
            metrics.observe("tg_batch_files", len(files), source="telegram")
            for f in files:
                await self.create_note_from_file(user_id, f)
            await self.send_message(
                user_id,
                f"??? ???????????????? {len(files)} ????????????. ?????????????????? ????????????????.",
            )
        except Exception as exc:  # noqa: BLE001 - keep original error behavior
            status = "error"
            error = type(exc).__name__
            metrics.increment("tg_batch_errors_total", source="telegram", reason="exception")
            raise
        finally:
            duration_ms = int((time.monotonic() - start) * 1000)
            log_kv(
                logger,
                "tg_batch_finish",
                user_id=user_id,
                batch_id=batch_id,
                count=len(files),
                status=status,
                error=error,
                duration_ms=duration_ms,
                media_group_id=media_group_id,
            )
            metrics.observe("tg_batch_duration_ms", duration_ms, source="telegram", status=status)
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
        self.user_locks.pop(user_id, None)
        self.batches.pop(user_id, None)
