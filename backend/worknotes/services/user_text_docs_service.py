from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import select, func, or_, update, delete

from worknotes.db.models import Doc, DocFolder
from worknotes.db.session import SessionLocal


USER_TEXT_MIMES = {"text/markdown", "text/plain"}


def _normalize_name(name: str) -> str:
    return (name or "").strip()


def _is_user_text_doc(doc: Doc) -> bool:
    return (
        doc.kind == "text"
        and doc.tg_file_id is None
        and doc.mime in USER_TEXT_MIMES
    )


def _content_size_bytes(content: str) -> int:
    return len((content or "").encode("utf-8"))


async def list_folders(user_id: int) -> list[DocFolder]:
    async with SessionLocal() as session:
        res = await session.execute(
            select(DocFolder)
            .where(DocFolder.user_id == user_id)
            .order_by(DocFolder.sort_order.asc(), DocFolder.name.asc())
        )
        return list(res.scalars().all())


async def create_folder(user_id: int, name: str) -> DocFolder:
    clean = _normalize_name(name)
    if not clean:
        raise ValueError("FOLDER_NAME_EMPTY")

    async with SessionLocal() as session:
        existing = await session.execute(
            select(DocFolder).where(
                DocFolder.user_id == user_id,
                DocFolder.name == clean,
            )
        )
        if existing.scalar_one_or_none():
            raise ValueError("FOLDER_NAME_TAKEN")

        folder = DocFolder(user_id=user_id, name=clean)
        session.add(folder)
        await session.commit()
        await session.refresh(folder)
        return folder


async def rename_folder(user_id: int, folder_id: int, name: str) -> DocFolder:
    clean = _normalize_name(name)
    if not clean:
        raise ValueError("FOLDER_NAME_EMPTY")

    async with SessionLocal() as session:
        res = await session.execute(
            select(DocFolder).where(
                DocFolder.user_id == user_id,
                DocFolder.id == folder_id,
            )
        )
        folder = res.scalar_one_or_none()
        if not folder:
            raise ValueError("FOLDER_NOT_FOUND")

        existing = await session.execute(
            select(DocFolder).where(
                DocFolder.user_id == user_id,
                DocFolder.name == clean,
                DocFolder.id != folder_id,
            )
        )
        if existing.scalar_one_or_none():
            raise ValueError("FOLDER_NAME_TAKEN")

        folder.name = clean
        await session.commit()
        await session.refresh(folder)
        return folder


async def delete_folder(user_id: int, folder_id: int) -> int:
    async with SessionLocal() as session:
        res = await session.execute(
            select(DocFolder).where(
                DocFolder.user_id == user_id,
                DocFolder.id == folder_id,
            )
        )
        folder = res.scalar_one_or_none()
        if not folder:
            raise ValueError("FOLDER_NOT_FOUND")

        unassign = await session.execute(
            update(Doc)
            .where(Doc.user_id == user_id, Doc.folder_id == folder_id)
            .values(folder_id=None)
        )
        await session.execute(
            delete(DocFolder).where(DocFolder.id == folder_id)
        )
        await session.commit()
        return int(unassign.rowcount or 0)


async def list_user_text_docs(
    user_id: int,
    folder_id: Optional[int],
    q: Optional[str],
    page: int,
    page_size: int,
) -> tuple[list[Doc], int]:
    page = max(1, int(page or 1))
    page_size = max(1, min(int(page_size or 50), 200))
    offset = (page - 1) * page_size

    filters = [
        Doc.user_id == user_id,
        Doc.kind == "text",
        Doc.tg_file_id.is_(None),
        Doc.mime.in_(USER_TEXT_MIMES),
    ]

    if folder_id is not None:
        if folder_id == 0:
            filters.append(Doc.folder_id.is_(None))
        elif folder_id > 0:
            async with SessionLocal() as session:
                res = await session.execute(
                    select(DocFolder).where(
                        DocFolder.user_id == user_id,
                        DocFolder.id == folder_id,
                    )
                )
                if not res.scalar_one_or_none():
                    raise ValueError("FOLDER_NOT_FOUND")
            filters.append(Doc.folder_id == folder_id)
        else:
            raise ValueError("FOLDER_ID_INVALID")

    if q:
        like = f"%{q.strip()}%"
        filters.append(or_(Doc.title.ilike(like), Doc.content.ilike(like)))

    async with SessionLocal() as session:
        total = await session.execute(
            select(func.count())
            .select_from(Doc)
            .where(*filters)
        )
        total_count = int(total.scalar_one())

        res = await session.execute(
            select(Doc)
            .where(*filters)
            .order_by(Doc.updated_at.desc())
            .offset(offset)
            .limit(page_size)
        )
        items = list(res.scalars().all())
        return items, total_count


async def create_user_text_doc(
    user_id: int,
    title: Optional[str],
    mime: str,
    content: Optional[str],
    folder_id: Optional[int],
) -> Doc:
    clean_title = (title or "").strip() or "Untitled"

    if mime not in USER_TEXT_MIMES:
        raise ValueError("DOC_INVALID_MIME")

    async with SessionLocal() as session:
        if folder_id is not None:
            res = await session.execute(
                select(DocFolder).where(
                    DocFolder.user_id == user_id,
                    DocFolder.id == folder_id,
                )
            )
            if not res.scalar_one_or_none():
                raise ValueError("FOLDER_NOT_FOUND")

        content_value = content if content is not None else ""
        doc = Doc(
            user_id=user_id,
            title=clean_title,
            kind="text",
            mime=mime,
            tg_file_id=None,
            file_name=None,
            content=content_value,
            size_bytes=_content_size_bytes(content_value),
            content_updated_at=datetime.utcnow(),
            folder_id=folder_id,
        )
        session.add(doc)
        await session.commit()
        await session.refresh(doc)
        return doc


async def patch_user_text_doc(
    user_id: int,
    doc_id: int,
    title: Optional[str] = None,
    folder_id: Optional[int] = None,
) -> Doc:
    async with SessionLocal() as session:
        res = await session.execute(
            select(Doc).where(Doc.user_id == user_id, Doc.id == doc_id)
        )
        doc = res.scalar_one_or_none()
        if not doc or not _is_user_text_doc(doc):
            raise ValueError("DOC_NOT_FOUND")

        if title is not None:
            clean_title = title.strip()
            if not clean_title:
                raise ValueError("DOC_TITLE_EMPTY")
            doc.title = clean_title

        if folder_id is not None:
            if folder_id == 0:
                doc.folder_id = None
            else:
                res = await session.execute(
                    select(DocFolder).where(
                        DocFolder.user_id == user_id,
                        DocFolder.id == folder_id,
                    )
                )
                if not res.scalar_one_or_none():
                    raise ValueError("FOLDER_NOT_FOUND")
                doc.folder_id = folder_id

        await session.commit()
        await session.refresh(doc)
        return doc


async def delete_user_text_doc(user_id: int, doc_id: int) -> None:
    async with SessionLocal() as session:
        res = await session.execute(
            select(Doc).where(Doc.user_id == user_id, Doc.id == doc_id)
        )
        doc = res.scalar_one_or_none()
        if not doc or not _is_user_text_doc(doc):
            raise ValueError("DOC_NOT_FOUND")

        await session.delete(doc)
        await session.commit()
