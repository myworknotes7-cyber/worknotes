from __future__ import annotations

from typing import Optional
from urllib.parse import urlparse

from sqlalchemy import select, func, update, delete

from worknotes.db.models import Folder, Note
from worknotes.db.session import SessionLocal
from worknotes.services.rule_matcher import extract_urls

MATCHER_TYPES = {"domain", "file_ext", "mime"}
FREE_MAX_FOLDERS = 10


def _normalize_name(name: str) -> str:
    return (name or "").strip()


def _normalize_matcher_type(value: str) -> str:
    v = (value or "").strip().lower()
    if v not in MATCHER_TYPES:
        raise ValueError("MATCHER_TYPE_INVALID")
    return v


def _normalize_matcher_value(matcher_type: str, value: str) -> str:
    clean = (value or "").strip()
    if not clean:
        raise ValueError("MATCHER_VALUE_EMPTY")
    if matcher_type == "domain":
        value = clean.lower().lstrip(".")
        if value.startswith("www."):
            value = value[4:]
        return value
    if matcher_type == "file_ext":
        return clean.lower()
    if matcher_type == "mime":
        return clean.lower()
    return clean


def _domain_from_url(url: str | None) -> str | None:
    if not url:
        return None
    try:
        parsed = urlparse(url)
    except Exception:
        return None
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    return host or None


def _first_domain_from_text(text: str | None) -> str | None:
    detected = extract_urls(text)
    if not detected:
        return None
    return detected[0].domain


def _match_domain(note: Note, matcher_value: str) -> bool:
    url = getattr(note, "url", None)
    domain = _domain_from_url(url) if url else None
    if not domain:
        domain = _first_domain_from_text(note.text)
    if not domain:
        return False
    return domain == matcher_value


def _match_file_ext(note: Note, matcher_value: str) -> bool:
    if not note.file_name:
        return False
    return note.file_name.lower().endswith(matcher_value)


def _match_mime(note: Note, matcher_value: str) -> bool:
    if not note.mime:
        return False
    return note.mime.lower() == matcher_value


def _matches(note: Note, matcher_type: str, matcher_value: str) -> bool:
    if matcher_type == "domain":
        return _match_domain(note, matcher_value)
    if matcher_type == "file_ext":
        return _match_file_ext(note, matcher_value)
    if matcher_type == "mime":
        return _match_mime(note, matcher_value)
    return False


def derive_file_kind_from_note(note: Note) -> str | None:
    url = getattr(note, "url", None)
    domain = _domain_from_url(url) if url else None
    if not domain:
        domain = _first_domain_from_text(note.text)
    if domain:
        return domain
    if note.file_name:
        name = note.file_name.strip()
        if "." in name:
            ext = "." + name.rsplit(".", 1)[-1].lower()
            if len(ext) > 1:
                return ext
    if note.mime:
        return note.mime.strip().lower()
    return None


def matcher_from_file_kind(file_kind: str) -> tuple[str, str]:
    kind = (file_kind or "").strip().lower()
    if not kind:
        raise ValueError("FILE_KIND_EMPTY")
    if kind.startswith("."):
        return "file_ext", kind
    if "/" in kind:
        return "mime", kind
    return "domain", kind


async def list_folders(user_id: int) -> list[Folder]:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Folder)
            .where(Folder.user_id == user_id)
            .order_by(Folder.name.asc())
        )
        return list(res.scalars().all())


async def count_folders(user_id: int) -> int:
    async with SessionLocal() as s:
        res = await s.execute(
            select(func.count()).select_from(Folder).where(Folder.user_id == user_id)
        )
        return int(res.scalar_one())


async def create_folder(user_id: int, name: str, matcher_type: str, matcher_value: str) -> Folder:
    clean_name = _normalize_name(name)
    if not clean_name:
        raise ValueError("FOLDER_NAME_EMPTY")

    m_type = _normalize_matcher_type(matcher_type)
    m_value = _normalize_matcher_value(m_type, matcher_value)

    async with SessionLocal() as s:
        existing = await s.execute(
            select(Folder).where(Folder.user_id == user_id, Folder.name == clean_name)
        )
        if existing.scalar_one_or_none():
            raise ValueError("FOLDER_NAME_TAKEN")

        folder = Folder(
            user_id=user_id,
            name=clean_name,
            matcher_type=m_type,
            matcher_value=m_value,
        )
        s.add(folder)
        await s.commit()
        await s.refresh(folder)
        return folder


async def patch_folder(
    user_id: int,
    folder_id: int,
    name: Optional[str] = None,
    matcher_type: Optional[str] = None,
    matcher_value: Optional[str] = None,
) -> Folder:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Folder).where(Folder.user_id == user_id, Folder.id == folder_id)
        )
        folder = res.scalar_one_or_none()
        if not folder:
            raise ValueError("FOLDER_NOT_FOUND")

        if name is not None:
            clean_name = _normalize_name(name)
            if not clean_name:
                raise ValueError("FOLDER_NAME_EMPTY")
            existing = await s.execute(
                select(Folder).where(
                    Folder.user_id == user_id,
                    Folder.name == clean_name,
                    Folder.id != folder_id,
                )
            )
            if existing.scalar_one_or_none():
                raise ValueError("FOLDER_NAME_TAKEN")
            folder.name = clean_name

        if matcher_type is not None:
            folder.matcher_type = _normalize_matcher_type(matcher_type)

        if matcher_value is not None:
            if not getattr(folder, "matcher_type", None):
                raise ValueError("MATCHER_TYPE_REQUIRED")
            folder.matcher_value = _normalize_matcher_value(folder.matcher_type, matcher_value)

        await s.commit()
        await s.refresh(folder)
        return folder


async def delete_folder(user_id: int, folder_id: int) -> int:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Folder).where(Folder.user_id == user_id, Folder.id == folder_id)
        )
        folder = res.scalar_one_or_none()
        if not folder:
            raise ValueError("FOLDER_NOT_FOUND")

        unassign = await s.execute(
            update(Note)
            .where(Note.user_id == user_id, Note.folder_id == folder_id)
            .values(folder_id=None)
        )
        await s.execute(delete(Folder).where(Folder.id == folder_id))
        await s.commit()
        return int(unassign.rowcount or 0)


async def match_folder_for_note(user_id: int, note: Note) -> Folder | None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(Folder)
            .where(Folder.user_id == user_id)
            .order_by(Folder.created_at.asc())
        )
        folders = list(res.scalars().all())

    for folder in folders:
        if _matches(note, folder.matcher_type, folder.matcher_value):
            return folder
    return None


async def apply_folder_match(user_id: int, note: Note) -> None:
    if getattr(note, "folder_id", None) is not None:
        return
    folder = await match_folder_for_note(user_id, note)
    if folder:
        note.folder_id = folder.id
