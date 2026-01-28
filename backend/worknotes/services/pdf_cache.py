from __future__ import annotations

import hashlib
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import BinaryIO

from sqlalchemy import select, func

from worknotes.core.settings import settings
from worknotes.db.models import PdfCacheEntry
from worknotes.db.session import SessionLocal


class PdfCacheError(RuntimeError):
    pass


class PdfCacheTooLarge(PdfCacheError):
    pass


class PdfCache:
    def __init__(self) -> None:
        self.cache_dir = Path(settings.pdf_cache_dir)
        self.ttl_seconds = int(settings.pdf_cache_ttl_seconds)
        self.max_total_bytes = int(settings.pdf_cache_max_total_bytes)

    def _cache_path(self, tg_file_id: str) -> Path:
        digest = hashlib.sha256(tg_file_id.encode("utf-8")).hexdigest()
        return self.cache_dir / f"{digest}.pdf"

    async def _purge_expired(self, session, now: datetime) -> int:
        res = await session.execute(select(PdfCacheEntry).where(PdfCacheEntry.expires_at <= now))
        expired = list(res.scalars().all())
        removed = 0
        for entry in expired:
            try:
                os.remove(entry.file_path)
            except FileNotFoundError:
                pass
            await session.delete(entry)
            removed += 1
        return removed

    async def get(self, tg_file_id: str) -> Path | None:
        now = datetime.utcnow()
        async with SessionLocal() as session:
            res = await session.execute(
                select(PdfCacheEntry).where(PdfCacheEntry.tg_file_id == tg_file_id)
            )
            entry = res.scalar_one_or_none()
            if not entry:
                return None
            if entry.expires_at <= now:
                try:
                    os.remove(entry.file_path)
                except FileNotFoundError:
                    pass
                await session.delete(entry)
                await session.commit()
                return None
            path = Path(entry.file_path)
            if not path.exists():
                await session.delete(entry)
                await session.commit()
                return None
            entry.last_access_at = now
            await session.commit()
            return path

    async def put(self, tg_file_id: str, stream: BinaryIO, size_bytes: int | None = None) -> Path:
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        temp_path = self._cache_path(tg_file_id).with_suffix(".tmp")
        final_path = self._cache_path(tg_file_id)

        now = datetime.utcnow()
        size_hint = int(size_bytes or 0)

        if size_hint > 0 and self.max_total_bytes > 0 and size_hint > self.max_total_bytes:
            raise PdfCacheTooLarge("PDF exceeds cache limit")

        if size_hint > 0:
            async with SessionLocal() as session:
                await self._purge_expired(session, now)

                existing = await session.execute(
                    select(PdfCacheEntry).where(PdfCacheEntry.tg_file_id == tg_file_id)
                )
                existing_entry = existing.scalar_one_or_none()

                total = int(
                    (await session.execute(select(func.coalesce(func.sum(PdfCacheEntry.size_bytes), 0))))
                    .scalar_one()
                )
                if existing_entry:
                    total -= int(existing_entry.size_bytes or 0)
                    try:
                        os.remove(existing_entry.file_path)
                    except FileNotFoundError:
                        pass
                    await session.delete(existing_entry)

                if self.max_total_bytes > 0 and total + size_hint > self.max_total_bytes:
                    lru_res = await session.execute(
                        select(PdfCacheEntry).order_by(PdfCacheEntry.last_access_at.asc())
                    )
                    for entry in list(lru_res.scalars().all()):
                        try:
                            os.remove(entry.file_path)
                        except FileNotFoundError:
                            pass
                        total -= int(entry.size_bytes or 0)
                        await session.delete(entry)
                        if total + size_hint <= self.max_total_bytes:
                            break

                await session.commit()

        written = 0
        with temp_path.open("wb") as out:
            while True:
                chunk = stream.read(1024 * 256)
                if not chunk:
                    break
                out.write(chunk)
                written += len(chunk)

        size = int(size_bytes or written)
        if size <= 0:
            size = int(temp_path.stat().st_size)

        if self.max_total_bytes > 0 and size > self.max_total_bytes:
            temp_path.unlink(missing_ok=True)
            raise PdfCacheTooLarge("PDF exceeds cache limit")

        os.replace(temp_path, final_path)
        expires_at = now + timedelta(seconds=self.ttl_seconds)

        async with SessionLocal() as session:
            existing = await session.execute(
                select(PdfCacheEntry).where(PdfCacheEntry.tg_file_id == tg_file_id)
            )
            existing_entry = existing.scalar_one_or_none()

            total = int(
                (await session.execute(select(func.coalesce(func.sum(PdfCacheEntry.size_bytes), 0))))
                .scalar_one()
            )
            if existing_entry:
                total -= int(existing_entry.size_bytes or 0)
                try:
                    os.remove(existing_entry.file_path)
                except FileNotFoundError:
                    pass
                await session.delete(existing_entry)

            if self.max_total_bytes > 0 and total + size > self.max_total_bytes:
                lru_res = await session.execute(
                    select(PdfCacheEntry).order_by(PdfCacheEntry.last_access_at.asc())
                )
                for entry in list(lru_res.scalars().all()):
                    try:
                        os.remove(entry.file_path)
                    except FileNotFoundError:
                        pass
                    total -= int(entry.size_bytes or 0)
                    await session.delete(entry)
                    if total + size <= self.max_total_bytes:
                        break

            entry = PdfCacheEntry(
                tg_file_id=tg_file_id,
                file_path=str(final_path),
                size_bytes=size,
                created_at=now,
                expires_at=expires_at,
                last_access_at=now,
            )
            session.add(entry)
            await session.commit()

        return final_path
