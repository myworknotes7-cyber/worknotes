import re
from sqlalchemy import select, func

from worknotes.db.models import Note, Tag, DomainRule
from worknotes.services.user_service import get_user_rules
from worknotes.schemas import UserRules
from worknotes.services.domain_service import list_rules, SYSTEM_UNSORTED_SLUG
from worknotes.services.rule_matcher import match_note
from worknotes.services.file_kind_rule_service import file_kind_from_note, find_rule as find_file_kind_rule

URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)

SYSTEM_TAGS = {
    "video": "#video",
    "audio": "#audio",
    "voice": "#audio",
    "photo": "#photo",
    "document": "#doc",
    "linkfile": "#linkfile",
}

BOX_TO_SYS_TAG = {
    "video": "#video",
    "audio": "#audio",
    "photo": "#photo",
    "doc": "#doc",
    "linkfile": "#linkfile",
}


def _first_url(text: str | None) -> str | None:
    if not text:
        return None
    m = URL_RE.search(text)
    return m.group(0) if m else None


def _url_endswith(text: str | None, exts: list[str]) -> bool:
    url = _first_url(text)
    if not url:
        return False
    url_l = url.lower().split("?")[0].split("#")[0]
    return any(url_l.endswith("." + e.lower().lstrip(".")) for e in exts)


async def _get_or_create_tag(s, user_id: int, name: str) -> Tag:
    norm = (name or "").strip()
    if not norm:
        raise ValueError("empty tag")
    if not norm.startswith("#"):
        norm = "#" + norm
    if len(norm) > 32:
        raise ValueError("tag too long")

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


async def _apply_file_kind_rule(s, user_id: int, note: Note) -> None:
    file_kind = file_kind_from_note(file_name=note.file_name, mime=note.mime, text=note.text)
    if not file_kind:
        return
    rule = await find_file_kind_rule(user_id, file_kind)
    if not rule:
        return
    if rule.action == "delete":
        note.status = "deleted"
        return
    if rule.action == "move_to_inbox":
        note.domain = SYSTEM_UNSORTED_SLUG
        return
    if rule.action == "move_to_domain":
        note.domain = rule.target_id
        await _apply_domain_rule_tag(s, user_id, note, rule.target_id)


async def _domain_suggestion(user_id: int, note: Note) -> tuple[str | None, str | None, str | None]:
    """Return (mode, tag_name, matched_domain) if rule matches note's url."""
    rules = await list_rules(user_id)
    matched = match_note(note, rules)
    if not matched:
        return None, None, None
    rule = matched.rule
    return getattr(rule, "mode", None), getattr(rule, "tag_name", None), getattr(rule, "domain", None)


async def _apply_auto_rules_to_note(user_id: int, note: Note) -> str | None:
    rules_dict = await get_user_rules(user_id)
    rules = UserRules(**rules_dict)

    if note.type == "video" and rules.auto_video:
        return SYSTEM_TAGS["video"]
    if note.type in {"audio", "voice"} and rules.auto_audio:
        return SYSTEM_TAGS["audio"]
    if note.type == "photo" and rules.auto_photo:
        return SYSTEM_TAGS["photo"]
    if note.type == "document" and rules.auto_document:
        return SYSTEM_TAGS["document"]
    if note.type == "link" and rules.auto_link_files and _url_endswith(note.text, rules.link_file_exts):
        return SYSTEM_TAGS["linkfile"]
    return None
