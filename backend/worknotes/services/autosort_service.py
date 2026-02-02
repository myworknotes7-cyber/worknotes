from __future__ import annotations

import uuid
from collections import defaultdict
from typing import Iterable, Sequence

from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from worknotes.db.models import AutoSortPlan, AutoSortRun, DomainRule, Note, Tag
from worknotes.db.session import SessionLocal
from worknotes.schemas import UserRules
from worknotes.services.autosort_engine import build_autosort_plan, extract_urls, _system_tag_for_note
from worknotes.services.domain_service import normalize_domain, SYSTEM_UNSORTED_SLUG
from worknotes.services.user_service import get_user_rules
from worknotes.services.file_kind_rule_service import file_kind_from_note, find_rule as find_file_kind_rule
from worknotes.services.observed_patterns_service import record_observed_pattern

SYSTEM_TAG_TO_FIELD = {
    "#video": "video",
    "#audio": "audio",
    "#photo": "photo",
    "#doc": "document",
    "#linkfile": "linkfile",
}
AUTOSORT_IGNORED_TAG = "#autosort_ignored"


def _normalize_tag(name: str) -> str:
    n = (name or "").strip()
    if not n:
        return ""
    if not n.startswith("#"):
        n = "#" + n
    if len(n) > 32:
        return ""
    return n


def _preview_summary(items: Sequence[dict]) -> dict:
    summary = {"ready": 0, "needs_review": 0, "no_changes": 0, "by_rule": {}}
    for item in items:
        tags = item.get("tags_to_add") or []
        if not tags:
            summary["no_changes"] += 1
        if item.get("needs_review"):
            summary["needs_review"] += 1
        elif tags:
            summary["ready"] += 1

        matched = item.get("matched_rule") or {}
        rule_id = matched.get("rule_id")
        if rule_id is not None and tags:
            key = str(rule_id)
            summary["by_rule"][key] = summary["by_rule"].get(key, 0) + 1
    return summary


async def create_autosort_plan(
    user_id: int,
    include_tagged: bool,
    limit: int | None,
    include_ignored: bool = False,
    offset: int | None = None,
) -> dict:
    async with SessionLocal() as s:
        q = (
            select(Note)
            .options(selectinload(Note.tags))
            .where(Note.user_id == user_id, Note.status == "active")
            .order_by(Note.created_at.asc())
        )
        q = q.where(Note.domain.is_(None))
        if include_tagged:
            if not include_ignored:
                q = q.where(~Note.tags.any(Tag.name == AUTOSORT_IGNORED_TAG))
        else:
            if include_ignored:
                q = q.where((~Note.tags.any()) | (Note.tags.any(Tag.name == AUTOSORT_IGNORED_TAG)))
            else:
                q = q.where(~Note.tags.any())
        if offset:
            q = q.offset(int(offset))
        if limit:
            q = q.limit(int(limit))
        res = await s.execute(q)
        notes = list(res.scalars().all())

        # Apply observed file-kind rules before building the plan
        if notes:
            await _apply_file_kind_rules(s, user_id, notes)
            # Filter out notes that were auto-moved or deleted
            notes = [n for n in notes if n.status == "active" and n.domain is None]

        res_rules = await s.execute(select(DomainRule).where(DomainRule.user_id == user_id))
        rules = list(res_rules.scalars().all())

        rules_dict = await get_user_rules(user_id)
        user_rules = UserRules(**rules_dict)

        plan = build_autosort_plan(notes, rules, user_rules)
        ignored_by_note_id = {
            int(note.id): (AUTOSORT_IGNORED_TAG in _note_tag_names(note))
            for note in notes
        }
        for item in plan["items"]:
            note_id = int(item.get("note_id") or 0)
            item["ignored"] = bool(ignored_by_note_id.get(note_id, False))
        summary = _preview_summary(plan["items"])

        plan_row = AutoSortPlan(
            id=plan["plan_id"],
            user_id=user_id,
            payload={"items": plan["items"], "summary": summary},
        )
        s.add(plan_row)
        await s.commit()
        await s.refresh(plan_row)

        return {
            "plan_id": plan_row.id,
            "created_at": plan_row.created_at.isoformat(),
            "items": plan["items"],
            "summary": summary,
        }


async def _get_or_create_tag(s, user_id: int, name: str) -> Tag:
    norm = _normalize_tag(name)
    if not norm:
        raise ValueError("empty tag")

    res = await s.execute(select(Tag).where(Tag.user_id == user_id, Tag.name == norm))
    tag = res.scalar_one_or_none()
    if tag:
        return tag

    res = await s.execute(
        select(Tag).where(Tag.user_id == user_id, func.lower(Tag.name) == norm.lower())
    )
    tag = res.scalar_one_or_none()
    if tag:
        return tag

    tag = Tag(user_id=user_id, name=norm)
    s.add(tag)
    await s.flush()
    return tag


def _note_tag_ids(note: Note) -> set[int]:
    return {int(t.id) for t in (note.tags or [])}


def _note_tag_names(note: Note) -> set[str]:
    return {_normalize_tag(t.name) for t in (note.tags or []) if _normalize_tag(t.name)}


async def _apply_domain_rule_tag(s, user_id: int, note: Note, domain: str) -> None:
    res = await s.execute(
        select(DomainRule).where(DomainRule.user_id == user_id, DomainRule.domain == domain)
    )
    rule = res.scalar_one_or_none()
    if not rule or not rule.tag_name:
        return
    tag = await _get_or_create_tag(s, user_id, rule.tag_name)
    if all(t.id != tag.id for t in note.tags):
        note.tags.append(tag)


async def _apply_file_kind_rules(s, user_id: int, notes: list[Note]) -> None:
    changed = False
    for note in notes:
        if note.domain is not None or note.status != "active":
            continue
        file_kind = file_kind_from_note(file_name=note.file_name, mime=note.mime, text=note.text)
        if not file_kind:
            continue
        rule = await find_file_kind_rule(user_id, file_kind)
        if not rule:
            continue
        if rule.action == "delete":
            note.status = "deleted"
            changed = True
            continue
        if rule.action == "move_to_inbox":
            note.domain = SYSTEM_UNSORTED_SLUG
            changed = True
            continue
        if rule.action == "move_to_domain":
            note.domain = rule.target_id
            await _apply_domain_rule_tag(s, user_id, note, rule.target_id)
            changed = True
    if changed:
        await s.commit()


def _tags_to_apply(names: Iterable[str]) -> list[str]:
    out: list[str] = []
    for raw in names or []:
        norm = _normalize_tag(raw)
        if norm and norm not in out:
            out.append(norm)
    return out


def _matched_rule_key(item: dict) -> tuple[str | None, str | None]:
    matched = item.get("matched_rule") or {}
    rule_id = matched.get("rule_id")
    tag_name = matched.get("name")
    return (str(rule_id) if rule_id is not None else None, _normalize_tag(tag_name or ""))


async def apply_autosort_plan(
    user_id: int,
    plan_id: str,
    note_ids: list[int] | None,
    apply_needs_review: bool,
) -> dict:
    async with SessionLocal() as s:
        res = await s.execute(select(AutoSortPlan).where(AutoSortPlan.user_id == user_id, AutoSortPlan.id == plan_id))
        plan = res.scalar_one_or_none()
        if not plan:
            raise ValueError("plan not found")

        items = list((plan.payload or {}).get("items") or [])
        if note_ids:
            id_set = {int(x) for x in note_ids}
            items = [item for item in items if int(item.get("note_id") or 0) in id_set]

        tag_cache: dict[str, Tag] = {}
        by_tag: dict[str, int] = defaultdict(int)
        by_rule: dict[str, int] = defaultdict(int)
        applied_items: list[dict] = []

        applied_count = 0
        skipped_count = 0

        for item in items:
            if item.get("ignored"):
                skipped_count += 1
                continue
            if item.get("needs_review") and not apply_needs_review:
                skipped_count += 1
                continue

            tags_to_add = _tags_to_apply(item.get("tags_to_add") or [])
            if not tags_to_add:
                skipped_count += 1
                continue

            note_id = int(item.get("note_id") or 0)
            res_note = await s.execute(
                select(Note)
                .where(Note.user_id == user_id, Note.id == note_id)
                .options(selectinload(Note.tags))
            )
            note = res_note.scalar_one_or_none()
            if not note:
                skipped_count += 1
                continue

            tag_ids = _note_tag_ids(note)
            tag_names = _note_tag_names(note)
            tags_added: list[str] = []

            for tag_name in tags_to_add:
                if tag_name in tag_names:
                    continue
                tag = tag_cache.get(tag_name)
                if not tag:
                    tag = await _get_or_create_tag(s, user_id, tag_name)
                    tag_cache[tag_name] = tag
                if tag.id in tag_ids:
                    continue
                note.tags.append(tag)
                tag_ids.add(int(tag.id))
                tag_names.add(tag_name)
                tags_added.append(tag_name)

            if tags_added:
                applied_count += 1
                for tag_name in tags_added:
                    by_tag[tag_name] += 1
                rule_id, rule_tag = _matched_rule_key(item)
                if rule_id and rule_tag and rule_tag in tags_added:
                    by_rule[rule_id] += 1
                applied_items.append({"note_id": note_id, "tags_added": tags_added})
            else:
                skipped_count += 1

        run_id = str(uuid.uuid4())
        run_row = AutoSortRun(
            id=run_id,
            user_id=user_id,
            plan_id=plan_id,
            payload={"items": applied_items},
        )
        s.add(run_row)
        await s.commit()

        return {
            "run_id": run_id,
            "applied_count": applied_count,
            "skipped_count": skipped_count,
            "by_rule": dict(by_rule),
            "by_tag": dict(by_tag),
        }


async def resolve_autosort_apply(
    user_id: int,
    note_id: int,
    chosen_domain: str,
    chosen_rule_id: str | None,
    apply_system_tags: bool,
    remember_primary_domain: bool,
) -> dict:
    async with SessionLocal() as s:
        res_note = await s.execute(
            select(Note)
            .where(Note.user_id == user_id, Note.id == note_id)
            .options(selectinload(Note.tags))
        )
        note = res_note.scalar_one_or_none()
        if not note:
            raise KeyError("note not found")

        res_rules = await s.execute(select(DomainRule).where(DomainRule.user_id == user_id))
        rules = list(res_rules.scalars().all())

        rules_dict = await get_user_rules(user_id)
        user_rules = UserRules(**rules_dict)

        plan = build_autosort_plan([note], rules, user_rules)
        items = list(plan.get("items") or [])
        if not items:
            raise ValueError("plan has no items")

        chosen_norm = normalize_domain(chosen_domain) if chosen_domain else ""
        if chosen_norm.startswith("conflict-"):
            raise ValueError("conflict_domain_not_allowed")
        is_unsorted = chosen_norm == SYSTEM_UNSORTED_SLUG
        domain_tags: list[str] = []
        if is_unsorted:
            chosen_rule_id = None
        elif chosen_rule_id is not None:
            try:
                rule_id = int(chosen_rule_id)
            except (TypeError, ValueError) as exc:
                raise ValueError("chosen_rule_id invalid") from exc
            res_rule = await s.execute(
                select(DomainRule).where(DomainRule.user_id == user_id, DomainRule.id == rule_id)
            )
            selected_rule = res_rule.scalar_one_or_none()
            if not selected_rule:
                raise ValueError("chosen_rule_id not found")
            rule_domain = normalize_domain(selected_rule.domain) if selected_rule.domain else ""
            if rule_domain != chosen_norm:
                raise ValueError("chosen_rule_id not in chosen_domain")
            domain_tags = _tags_to_apply([selected_rule.tag_name])

        system_tags: list[str] = []
        if apply_system_tags:
            detected = extract_urls(getattr(note, "text", None))
            sys_tag = _system_tag_for_note(
                getattr(note, "type", ""),
                getattr(note, "text", None),
                user_rules,
                detected,
            )
            if sys_tag:
                system_tags = _tags_to_apply([sys_tag])

        tags_requested = _tags_to_apply([*system_tags, *domain_tags])

        tag_cache: dict[str, Tag] = {}
        tag_ids = _note_tag_ids(note)
        tag_names = _note_tag_names(note)
        tags_added: list[str] = []
        already_present: list[str] = []

        for tag_name in tags_requested:
            if tag_name in tag_names:
                already_present.append(tag_name)
                continue
            tag = tag_cache.get(tag_name)
            if not tag:
                tag = await _get_or_create_tag(s, user_id, tag_name)
                tag_cache[tag_name] = tag
            if tag.id in tag_ids:
                already_present.append(tag_name)
                continue
            note.tags.append(tag)
            tag_ids.add(int(tag.id))
            tag_names.add(tag_name)
            tags_added.append(tag_name)

        if chosen_norm:
            note.domain = chosen_norm

        run_id = str(uuid.uuid4())
        run_row = AutoSortRun(
            id=run_id,
            user_id=user_id,
            plan_id=plan.get("plan_id"),
            payload={
                "items": [
                    {
                        "note_id": int(note.id),
                        "tags_added": tags_added,
                        "primary_domain": chosen_domain,
                        "chosen_rule_id": chosen_rule_id,
                        "apply_system_tags": bool(apply_system_tags),
                        "remember_primary_domain": bool(remember_primary_domain),
                    }
                ]
            },
        )
        s.add(run_row)
        await s.commit()

        file_kind = file_kind_from_note(file_name=note.file_name, mime=note.mime, text=note.text)
        if chosen_norm == SYSTEM_UNSORTED_SLUG:
            action = "move_to_inbox"
            target_id = "inbox"
        else:
            action = "move_to_domain"
            target_id = chosen_norm or ""

    if file_kind and target_id:
        await record_observed_pattern(
            user_id,
            file_kind=file_kind,
            action=action,
            target_id=target_id,
        )

    return {
        "run_id": run_id,
        "applied": True,
        "added_tags": tags_added,
        "already_present": already_present,
        "note_id": int(note.id),
    }


async def undo_autosort_run(user_id: int, run_id: str | None) -> dict:
    async with SessionLocal() as s:
        async with s.begin():
            if run_id:
                res = await s.execute(select(AutoSortRun).where(AutoSortRun.user_id == user_id, AutoSortRun.id == run_id))
                run = res.scalar_one_or_none()
            else:
                res = await s.execute(
                    select(AutoSortRun)
                    .where(AutoSortRun.user_id == user_id)
                    .order_by(AutoSortRun.created_at.desc())
                    .limit(1)
                )
                run = res.scalar_one_or_none()

            if not run:
                return {"undone_count": 0, "by_tag": {}}

            items = list((run.payload or {}).get("items") or [])
            by_tag: dict[str, int] = defaultdict(int)
            removed_notes = 0

            for item in items:
                note_id = int(item.get("note_id") or 0)
                if not note_id:
                    continue

                res_note = await s.execute(
                    select(Note)
                    .where(Note.user_id == user_id, Note.id == note_id)
                    .options(selectinload(Note.tags))
                )
                note = res_note.scalar_one_or_none()
                if not note:
                    continue

                changed = False
                tags_to_remove = _tags_to_apply(item.get("tags_added") or [])
                if tags_to_remove and note.tags:
                    remaining = []
                    removed_any = False
                    for tag in note.tags:
                        norm = _normalize_tag(tag.name)
                        if norm and norm in tags_to_remove:
                            by_tag[norm] += 1
                            removed_any = True
                        else:
                            remaining.append(tag)
                    note.tags = remaining
                    if removed_any:
                        changed = True

                primary_domain = item.get("primary_domain")
                primary_norm = normalize_domain(primary_domain) if primary_domain else ""
                if primary_norm and note.domain == primary_norm:
                    note.domain = None
                    changed = True

                if changed:
                    removed_notes += 1

            return {"undone_count": removed_notes, "by_tag": dict(by_tag)}


async def quick_apply_autosort(user_id: int) -> dict:
    preview = await create_autosort_plan(
        user_id,
        include_tagged=False,
        limit=None,
        include_ignored=False,
        offset=None,
    )
    apply_result = await apply_autosort_plan(
        user_id=user_id,
        plan_id=preview["plan_id"],
        note_ids=None,
        apply_needs_review=False,
    )

    stats = {"total": len(preview["items"]), "video": 0, "audio": 0, "photo": 0, "document": 0, "linkfile": 0}
    for tag_name, count in (apply_result.get("by_tag") or {}).items():
        field = SYSTEM_TAG_TO_FIELD.get(tag_name)
        if field:
            stats[field] += int(count)

    return {
        **stats,
        "run_id": apply_result.get("run_id"),
        "applied_count": apply_result.get("applied_count", 0),
        "skipped_count": apply_result.get("skipped_count", 0),
    }
