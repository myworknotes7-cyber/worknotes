from __future__ import annotations

from datetime import datetime
from typing import Literal

from sqlalchemy import select

from worknotes.core.settings import settings
from worknotes.db.models import Doc
from worknotes.db.session import SessionLocal
from worknotes.services.file_source import FileSource


def _doc_kind(mime: str) -> Literal["pdf", "text", "other"]:
    if mime == "application/pdf":
        return "pdf"
    if mime.startswith("text/"):
        return "text"
    return "other"


def _content_size_bytes(content: str) -> int:
    return len((content or "").encode("utf-8"))


async def get_doc(user_id: int, doc_id: int) -> Doc | None:
    async with SessionLocal() as session:
        res = await session.execute(
            select(Doc).where(Doc.user_id == user_id, Doc.id == doc_id)
        )
        return res.scalar_one_or_none()


async def ensure_doc_size(doc: Doc, file_source: FileSource) -> Doc:
    if doc.size_bytes is not None or not doc.tg_file_id:
        return doc
    meta = file_source.get_meta(doc.tg_file_id)
    size = int(meta.get("size_bytes") or 0)
    async with SessionLocal() as session:
        res = await session.execute(select(Doc).where(Doc.id == doc.id))
        db_doc = res.scalar_one_or_none()
        if not db_doc:
            return doc
        db_doc.size_bytes = size
        if not db_doc.file_name:
            db_doc.file_name = meta.get("file_name")
        await session.commit()
        await session.refresh(db_doc)
        return db_doc


async def get_doc_content(user_id: int, doc_id: int, file_source: FileSource) -> dict:
    async with SessionLocal() as session:
        res = await session.execute(
            select(Doc).where(Doc.user_id == user_id, Doc.id == doc_id)
        )
        doc = res.scalar_one_or_none()
        if not doc:
            raise ValueError("DOC_NOT_FOUND")

        if doc.content is not None:
            size_bytes = doc.size_bytes or _content_size_bytes(doc.content)
            return {
                "mode": "editable",
                "content": doc.content,
                "size_bytes": size_bytes,
                "version": doc.content_version,
            }

        if doc.mime and doc.mime.startswith("text/") and doc.tg_file_id:
            meta = file_source.get_meta(doc.tg_file_id)
            size_bytes = int(meta.get("size_bytes") or 0)
            if size_bytes <= settings.text_max_edit_bytes:
                with file_source.open_stream(doc.tg_file_id) as stream:
                    raw = stream.read()
                content = raw.decode("utf-8", errors="replace")
                doc.content = content
                doc.size_bytes = size_bytes
                doc.content_version = doc.content_version or 1
                doc.content_updated_at = datetime.utcnow()
                await session.commit()
                return {
                    "mode": "editable",
                    "content": content,
                    "size_bytes": size_bytes,
                    "version": doc.content_version,
                }

            doc.size_bytes = size_bytes
            await session.commit()
            return {
                "mode": "readonly",
                "content": None,
                "size_bytes": size_bytes,
            }

        return {
            "mode": "readonly",
            "content": None,
            "size_bytes": doc.size_bytes,
        }


async def update_doc_content(
    user_id: int,
    doc_id: int,
    content: str,
    version: int | None = None,
) -> dict:
    size_bytes = _content_size_bytes(content)
    if size_bytes > settings.text_max_edit_bytes:
        raise ValueError("CONTENT_TOO_LARGE")

    async with SessionLocal() as session:
        res = await session.execute(
            select(Doc).where(Doc.user_id == user_id, Doc.id == doc_id)
        )
        doc = res.scalar_one_or_none()
        if not doc:
            raise ValueError("DOC_NOT_FOUND")
        if not doc.mime or not doc.mime.startswith("text/"):
            raise ValueError("DOC_NOT_TEXT")
        if version is not None and doc.content_version != version:
            raise ValueError("VERSION_MISMATCH")

        doc.content = content
        doc.size_bytes = size_bytes
        doc.content_version = int(doc.content_version or 1) + 1
        doc.content_updated_at = datetime.utcnow()
        await session.commit()
        await session.refresh(doc)

        return {
            "ok": True,
            "version": doc.content_version,
            "updated_at": doc.updated_at.isoformat(),
        }


async def create_doc(
    user_id: int,
    title: str,
    mime: str,
    tg_file_id: str | None = None,
    file_name: str | None = None,
    content: str | None = None,
) -> Doc:
    kind = _doc_kind(mime or "")
    async with SessionLocal() as session:
        doc = Doc(
            user_id=user_id,
            title=title,
            kind=kind,
            mime=mime,
            tg_file_id=tg_file_id,
            file_name=file_name,
            content=content,
        )
        if content is not None:
            doc.size_bytes = _content_size_bytes(content)
            doc.content_updated_at = datetime.utcnow()
        session.add(doc)
        await session.commit()
        await session.refresh(doc)
        return doc
