from __future__ import annotations

import re
from urllib.parse import urlparse

from sqlalchemy import select, delete

from worknotes.db.models import FileKindRule
from worknotes.db.session import SessionLocal


def normalize_file_kind(file_kind: str) -> str:
    kind = (file_kind or "").strip().lower()
    if not kind:
        raise ValueError("file_kind required")
    if "/" in kind:
        parts = kind.split("/", 1)
        if len(parts) == 2 and parts[1] == "*":
            return f"{parts[0]}/*"
        return kind
    if not kind.startswith("."):
        kind = "." + kind
    return kind


_URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)
_TEXT_EXT_RE = re.compile(r"\.([A-Za-z0-9]{1,8})\b")


def _ext_from_name(name: str) -> str | None:
    clean = (name or "").strip().lower()
    if "." not in clean:
        return None
    ext = "." + clean.rsplit(".", 1)[-1]
    if len(ext) > 16:
        return None
    return ext


def _ext_from_url(text: str | None) -> str | None:
    if not text:
        return None
    m = _URL_RE.search(text)
    if not m:
        return None
    try:
        parsed = urlparse(m.group(0))
        return _ext_from_name(parsed.path)
    except Exception:
        return None


def _ext_from_text(text: str | None) -> str | None:
    if not text:
        return None
    m = _TEXT_EXT_RE.search(text)
    if not m:
        return None
    ext = "." + m.group(1).lower()
    return ext if len(ext) <= 16 else None


def file_kind_from_note(
    *,
    file_name: str | None,
    mime: str | None,
    text: str | None,
) -> str | None:
    ext = _ext_from_name(file_name or "")
    if ext:
        return ext
    ext = _ext_from_url(text)
    if ext:
        return ext
    ext = _ext_from_text(text)
    if ext:
        return ext
    if mime and "/" in mime:
        return f"{mime.split('/', 1)[0].lower()}/*"
    return None


async def create_rule(user_id: int, file_kind: str, action: str, target_id: str) -> FileKindRule:
    kind = normalize_file_kind(file_kind)
    act = (action or "").strip().lower()
    if act not in {"move_to_domain", "move_to_inbox", "delete"}:
        raise ValueError("invalid action")
    target = (target_id or "").strip()
    if not target:
        raise ValueError("target_id required")
    async with SessionLocal() as s:
        existing_kind = await s.execute(
            select(FileKindRule).where(
                FileKindRule.user_id == user_id,
                FileKindRule.file_kind == kind,
            )
        )
        existing_row = existing_kind.scalar_one_or_none()
        if existing_row:
            if (
                existing_row.action == act
                and existing_row.target_id == target
            ):
                raise ValueError("RULE_EXISTS")
            raise ValueError(f"RULE_CONFLICT:{kind}")

        existing = await s.execute(
            select(FileKindRule).where(
                FileKindRule.user_id == user_id,
                FileKindRule.file_kind == kind,
                FileKindRule.action == act,
                FileKindRule.target_id == target,
            )
        )
        if existing.scalar_one_or_none():
            raise ValueError("RULE_EXISTS")
        rule = FileKindRule(user_id=user_id, file_kind=kind, action=act, target_id=target)
        s.add(rule)
        await s.commit()
        await s.refresh(rule)
        return rule


async def find_rule(user_id: int, file_kind: str) -> FileKindRule | None:
    kind = normalize_file_kind(file_kind)
    async with SessionLocal() as s:
        res = await s.execute(
            select(FileKindRule)
            .where(FileKindRule.user_id == user_id, FileKindRule.file_kind == kind)
            .order_by(FileKindRule.created_at.desc())
            .limit(1)
        )
        return res.scalar_one_or_none()


async def delete_rule(user_id: int, rule_id: int) -> None:
    async with SessionLocal() as s:
        await s.execute(delete(FileKindRule).where(FileKindRule.user_id == user_id, FileKindRule.id == rule_id))
        await s.commit()
