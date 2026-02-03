from __future__ import annotations

from datetime import datetime

from sqlalchemy import select, update, delete

from worknotes.db.models import ObservedPattern, DomainRule, Folder
from worknotes.db.session import SessionLocal
from worknotes.services.file_kind_rule_service import create_rule, normalize_file_kind, find_rule
from worknotes.services.note_folder_service import matcher_from_file_kind
from worknotes.services.user_service import get_user_rules, set_user_rules

THRESHOLD = 5


def _now() -> datetime:
    return datetime.utcnow()


def _normalize_action(action: str) -> str:
    act = (action or "").strip().lower()
    if act not in {"move_to_domain", "move_to_inbox", "delete", "move_to_folder"}:
        raise ValueError("invalid action")
    return act


def _normalize_pattern_kind(file_kind: str, action: str) -> str:
    kind = (file_kind or "").strip().lower()
    if not kind:
        raise ValueError("file_kind required")
    if action == "move_to_folder":
        return kind
    return normalize_file_kind(kind)


def _pattern_key(file_kind: str, action: str, target_id: str) -> str:
    act = _normalize_action(action)
    kind = _normalize_pattern_kind(file_kind, act)
    target = (target_id or "").strip().lower()
    return f"{kind}|{act}|{target}"


async def _is_muted(user_id: int, file_kind: str, action: str, target_id: str) -> bool:
    rules = await get_user_rules(user_id)
    muted = rules.get("observed_pattern_mutes") or []
    key = _pattern_key(file_kind, action, target_id)
    return key in muted


async def record_observed_pattern(
    user_id: int,
    *,
    file_kind: str | None,
    action: str,
    target_id: str,
) -> None:
    if not file_kind:
        return
    act = _normalize_action(action)
    kind = _normalize_pattern_kind(file_kind, act)
    target = (target_id or "").strip()
    if not target:
        return
    if await _is_muted(user_id, kind, act, target):
        return

    async with SessionLocal() as s:
        res = await s.execute(
            select(ObservedPattern).where(
                ObservedPattern.user_id == user_id,
                ObservedPattern.file_kind == kind,
                ObservedPattern.action == act,
                ObservedPattern.target_id == target,
            )
        )
        row = res.scalar_one_or_none()
        if row:
            next_count = int(row.count or 0) + 1
            values = {"count": next_count, "updated_at": _now()}
            if next_count >= THRESHOLD and row.suggested_at is None:
                values["suggested_at"] = _now()
            await s.execute(update(ObservedPattern).where(ObservedPattern.id == row.id).values(**values))
        else:
            suggested_at = _now() if 1 >= THRESHOLD else None
            s.add(
                ObservedPattern(
                    user_id=user_id,
                    file_kind=kind,
                    action=act,
                    target_id=target,
                    count=1,
                    suggested_at=suggested_at,
                )
            )
        await s.commit()


async def get_suggestion(user_id: int) -> ObservedPattern | None:
    rules = await get_user_rules(user_id)
    muted = set(rules.get("observed_pattern_mutes") or [])
    async with SessionLocal() as s:
        res = await s.execute(
            select(ObservedPattern)
            .where(ObservedPattern.user_id == user_id, ObservedPattern.suggested_at.is_not(None))
            .order_by(ObservedPattern.suggested_at.asc(), ObservedPattern.id.asc())
            .limit(25)
        )
        rows = res.scalars().all()
        for row in rows:
            key = _pattern_key(row.file_kind, row.action, row.target_id)
            if key not in muted:
                return row
    return None


async def accept_suggestion(user_id: int, pattern_id: int) -> ObservedPattern:
    async with SessionLocal() as s:
        res = await s.execute(
            select(ObservedPattern).where(ObservedPattern.user_id == user_id, ObservedPattern.id == pattern_id)
        )
        row = res.scalar_one_or_none()
        if not row:
            raise ValueError("suggestion not found")

    if row.action == "move_to_folder":
        try:
            folder_id = int(row.target_id)
        except Exception as exc:
            raise ValueError("folder id invalid") from exc
        matcher_type, matcher_value = matcher_from_file_kind(row.file_kind)
        async with SessionLocal() as s:
            res = await s.execute(
                select(Folder).where(Folder.user_id == user_id, Folder.id == folder_id)
            )
            folder = res.scalar_one_or_none()
            if not folder:
                raise ValueError("folder not found")
            folder.matcher_type = matcher_type
            folder.matcher_value = matcher_value
            await s.commit()
    else:
        existing = await find_rule(user_id, row.file_kind)
        if not existing:
            await create_rule(user_id, row.file_kind, row.action, row.target_id)

    async with SessionLocal() as s:
        await s.execute(delete(ObservedPattern).where(ObservedPattern.user_id == user_id, ObservedPattern.id == row.id))
        await s.commit()
    return row


async def dismiss_suggestion(user_id: int, pattern_id: int) -> None:
    async with SessionLocal() as s:
        await s.execute(
            update(ObservedPattern)
            .where(ObservedPattern.user_id == user_id, ObservedPattern.id == pattern_id)
            .values(suggested_at=None, updated_at=_now())
        )
        await s.commit()


async def suppress_suggestion(user_id: int, pattern_id: int) -> None:
    async with SessionLocal() as s:
        res = await s.execute(
            select(ObservedPattern).where(ObservedPattern.user_id == user_id, ObservedPattern.id == pattern_id)
        )
        row = res.scalar_one_or_none()
        if not row:
            raise ValueError("suggestion not found")
        key = _pattern_key(row.file_kind, row.action, row.target_id)
        rules = await get_user_rules(user_id)
        muted = list(rules.get("observed_pattern_mutes") or [])
        if key not in muted:
            muted.append(key)
        rules["observed_pattern_mutes"] = muted
    await set_user_rules(user_id, rules)
    async with SessionLocal() as s:
        await s.execute(delete(ObservedPattern).where(ObservedPattern.user_id == user_id, ObservedPattern.id == pattern_id))
        await s.commit()


async def resolve_target_title(user_id: int, action: str, target_id: str) -> str:
    act = _normalize_action(action)
    if act == "move_to_inbox":
        return "Inbox"
    if act == "delete":
        return "Trash"
    if act == "move_to_folder":
        try:
            folder_id = int(target_id)
        except Exception:
            return target_id
        async with SessionLocal() as s:
            res = await s.execute(
                select(Folder).where(Folder.user_id == user_id, Folder.id == folder_id)
            )
            folder = res.scalar_one_or_none()
        if folder:
            return folder.name
        return target_id

    async with SessionLocal() as s:
        res = await s.execute(
            select(DomainRule).where(DomainRule.user_id == user_id, DomainRule.domain == target_id)
        )
        rule = res.scalar_one_or_none()
    if rule and rule.tag_name:
        name = rule.tag_name.lstrip("#")
        return name[:1].upper() + name[1:] if name else target_id
    return target_id
