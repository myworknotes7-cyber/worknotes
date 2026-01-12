from __future__ import annotations

from dataclasses import dataclass
import re
import uuid
from typing import Iterable, Sequence
from urllib.parse import urlparse

from worknotes.schemas import UserRules


URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)
URL_LEADING_PUNCT = "([{"
URL_TRAILING_PUNCT = ".,)]}"
URL_WRAP_PAIRS = {"(": ")", "[": "]", "{": "}"}

DETECTED_URLS_LIMIT = 5

DOMAIN_ALIASES = {
    "youtu.be": "youtube.com",
}
ENABLE_HABR_RU_ALIAS = False
if ENABLE_HABR_RU_ALIAS:
    DOMAIN_ALIASES["habr.ru"] = "habr.com"

SYSTEM_TAGS = {
    "video": "#video",
    "audio": "#audio",
    "voice": "#audio",
    "photo": "#photo",
    "document": "#doc",
    "linkfile": "#linkfile",
}


@dataclass(frozen=True)
class DetectedUrl:
    url: str
    domain: str | None
    position: int
    alias_applied: bool


def _clean_url(raw: str) -> str:
    url = (raw or "").strip()
    if not url:
        return ""
    while url and url[0] in URL_WRAP_PAIRS and url[-1] == URL_WRAP_PAIRS[url[0]]:
        url = url[1:-1].strip()
    url = url.lstrip(URL_LEADING_PUNCT)
    url = url.rstrip(URL_TRAILING_PUNCT)
    return url


def _domain_from_url(url: str) -> tuple[str | None, bool]:
    try:
        parsed = urlparse(url)
    except Exception:
        return None, False
    host = (parsed.hostname or "").lower()
    if not host:
        return None, False
    if host.startswith("www."):
        host = host[4:]
    alias = DOMAIN_ALIASES.get(host)
    if alias:
        return alias, True
    return host, False


def extract_urls(text: str | None) -> list[DetectedUrl]:
    if not text:
        return []
    out: list[DetectedUrl] = []
    for match in URL_RE.finditer(text):
        raw = match.group(0)
        cleaned = _clean_url(raw)
        if not cleaned:
            continue
        domain, alias_applied = _domain_from_url(cleaned)
        out.append(DetectedUrl(url=cleaned, domain=domain, position=match.start(), alias_applied=alias_applied))
    return out


def _normalize_tag(name: str) -> str:
    n = (name or "").strip()
    if not n:
        return ""
    if not n.startswith("#"):
        n = "#" + n
    if len(n) > 32:
        return ""
    return n


def _existing_tag_names(tags: Iterable[object] | None) -> set[str]:
    out: set[str] = set()
    for tag in tags or []:
        if isinstance(tag, str):
            name = tag
        else:
            name = getattr(tag, "name", "")
        norm = _normalize_tag(name)
        if norm:
            out.add(norm)
    return out


def _url_has_ext(url: str, exts: Iterable[str]) -> bool:
    base = url.split("?")[0].split("#")[0].lower()
    for ext in exts or []:
        clean = str(ext).lower().lstrip(".")
        if clean and base.endswith("." + clean):
            return True
    return False


def _system_tag_for_note(note_type: str, text: str | None, rules: UserRules, detected: list[DetectedUrl]) -> str | None:
    if note_type == "video" and rules.auto_video:
        return SYSTEM_TAGS["video"]
    if note_type in {"audio", "voice"} and rules.auto_audio:
        return SYSTEM_TAGS["audio"]
    if note_type == "photo" and rules.auto_photo:
        return SYSTEM_TAGS["photo"]
    if note_type == "document" and rules.auto_document:
        return SYSTEM_TAGS["document"]
    if note_type == "link" and rules.auto_link_files:
        url = detected[0].url if detected else None
        if url and _url_has_ext(url, rules.link_file_exts):
            return SYSTEM_TAGS["linkfile"]
    return None


def _matches(rule_domain: str, host: str, include_subdomains: bool) -> bool:
    if host == rule_domain:
        return True
    if include_subdomains and host.endswith("." + rule_domain):
        return True
    return False


def match_rule_for_host(rules: Sequence[object], host: str | None):
    if not host:
        return None
    ordered = sorted(
        rules or [],
        key=lambda r: len(getattr(r, "domain", "") or ""),
        reverse=True,
    )
    for rule in ordered:
        domain = getattr(rule, "domain", "")
        if domain and _matches(domain, host, bool(getattr(rule, "include_subdomains", False))):
            return rule
    return None


def _domain_stats(detected: list[DetectedUrl]) -> dict[str, dict[str, int]]:
    stats: dict[str, dict[str, int]] = {}
    for entry in detected:
        if not entry.domain:
            continue
        current = stats.get(entry.domain)
        if not current:
            stats[entry.domain] = {"count": 1, "first_pos": entry.position}
        else:
            current["count"] += 1
            if entry.position < current["first_pos"]:
                current["first_pos"] = entry.position
    return stats


def _select_primary_domain(
    detected: list[DetectedUrl],
    stats: dict[str, dict[str, int]],
) -> tuple[str | None, str, bool]:
    if not stats:
        return None, "no_links", False

    alias_applied = any(d.alias_applied for d in detected if d.domain)
    ordered = sorted(stats.items(), key=lambda item: (-item[1]["count"], item[1]["first_pos"]))
    primary = ordered[0][0]
    if len(ordered) == 1:
        reason = "alias_applied" if alias_applied else "single_domain"
        ambiguous = False
    else:
        top = ordered[0][1]
        second = ordered[1][1]
        reason = "multiple_domains_first_in_text" if top["count"] == second["count"] else "multiple_domains_frequency"
        ambiguous = any(
            entry["count"] == top["count"] and entry["first_pos"] == top["first_pos"]
            for _, entry in ordered[1:]
        )
    return primary, reason, ambiguous


def _rule_conflict(domain_rules: dict[str, object | None]) -> bool:
    ids = {getattr(rule, "id", None) for rule in domain_rules.values() if rule}
    return len(ids) > 1


def _tags_to_add(
    note: object,
    user_rules: UserRules,
    matched_rule: object | None,
    detected: list[DetectedUrl],
) -> list[str]:
    existing = _existing_tag_names(getattr(note, "tags", None))
    ordered: list[str] = []

    def add_tag(name: str) -> None:
        norm = _normalize_tag(name)
        if not norm or norm in existing or norm in ordered:
            return
        ordered.append(norm)

    sys_tag = _system_tag_for_note(getattr(note, "type", ""), getattr(note, "text", None), user_rules, detected)
    if sys_tag:
        add_tag(sys_tag)

    if matched_rule is not None:
        add_tag(getattr(matched_rule, "tag_name", ""))

    return ordered


def build_autosort_plan(
    notes: Sequence[object],
    rules: Sequence[object],
    user_rules: UserRules,
    url_limit: int = DETECTED_URLS_LIMIT,
) -> dict:
    plan_id = str(uuid.uuid4())
    items: list[dict] = []

    for note in notes or []:
        detected = extract_urls(getattr(note, "text", None))
        detected_urls = [d.url for d in detected][:url_limit]
        stats = _domain_stats(detected)
        primary_domain, reason, ambiguous = _select_primary_domain(detected, stats)

        domain_rules = {domain: match_rule_for_host(rules, domain) for domain in stats.keys()}
        matched_rule = domain_rules.get(primary_domain) if primary_domain else None
        needs_review = ambiguous or _rule_conflict(domain_rules)

        tags_to_add = _tags_to_add(note, user_rules, matched_rule, detected)

        items.append(
            {
                "note_id": getattr(note, "id", None),
                "detected_urls": detected_urls or None,
                "primary_domain": primary_domain,
                "matched_rule": (
                    {
                        "rule_id": getattr(matched_rule, "id", None),
                        "name": getattr(matched_rule, "tag_name", None),
                        "domain": getattr(matched_rule, "domain", None),
                    }
                    if matched_rule
                    else None
                ),
                "tags_to_add": tags_to_add,
                "needs_review": needs_review,
                "reason": reason,
            }
        )

    return {"plan_id": plan_id, "items": items}
