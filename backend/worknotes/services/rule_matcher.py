from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Iterable, Sequence
from urllib.parse import urlparse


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


@dataclass(frozen=True)
class DetectedUrl:
    url: str
    raw_domain: str | None
    domain: str | None
    position: int
    alias_applied: bool


@dataclass(frozen=True)
class MatchedRule:
    rule: object
    domain: str
    reason: str
    ambiguous: bool


def _clean_url(raw: str) -> str:
    url = (raw or "").strip()
    if not url:
        return ""
    while url and url[0] in URL_WRAP_PAIRS and url[-1] == URL_WRAP_PAIRS[url[0]]:
        url = url[1:-1].strip()
    url = url.lstrip(URL_LEADING_PUNCT)
    url = url.rstrip(URL_TRAILING_PUNCT)
    return url


def _raw_domain_from_url(url: str) -> str | None:
    try:
        parsed = urlparse(url)
    except Exception:
        return None
    host = (parsed.hostname or "").lower()
    if not host:
        return None
    if host.startswith("www."):
        host = host[4:]
    return host or None


def _domain_from_url(url: str) -> tuple[str | None, str | None, bool]:
    raw = _raw_domain_from_url(url)
    if not raw:
        return None, None, False
    alias = DOMAIN_ALIASES.get(raw)
    if alias:
        return raw, alias, True
    return raw, raw, False


def extract_urls(text: str | None) -> list[DetectedUrl]:
    if not text:
        return []
    out: list[DetectedUrl] = []
    for match in URL_RE.finditer(text):
        raw = match.group(0)
        cleaned = _clean_url(raw)
        if not cleaned:
            continue
        raw_domain, domain, alias_applied = _domain_from_url(cleaned)
        out.append(
            DetectedUrl(
                url=cleaned,
                raw_domain=raw_domain,
                domain=domain,
                position=match.start(),
                alias_applied=alias_applied,
            )
        )
    return out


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


def match_note(note: object, rules: Sequence[object], detected: list[DetectedUrl] | None = None) -> MatchedRule | None:
    if detected is None:
        detected = extract_urls(getattr(note, "text", None))
    stats = _domain_stats(detected)
    primary_domain, reason, ambiguous = _select_primary_domain(detected, stats)
    if not primary_domain:
        return None
    rule = match_rule_for_host(rules, primary_domain)
    if not rule:
        return None
    return MatchedRule(rule=rule, domain=primary_domain, reason=reason, ambiguous=ambiguous)
