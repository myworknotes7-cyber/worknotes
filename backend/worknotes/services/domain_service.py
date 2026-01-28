from __future__ import annotations

from urllib.parse import urlparse

from sqlalchemy import select, update, delete
from worknotes.db.models import Domain, DomainRule
from worknotes.db.session import SessionLocal

SYSTEM_UNSORTED_SLUG = "unsorted"
SYSTEM_UNSORTED_NAME = "Unsorted"

def normalize_domain(domain: str) -> str:
    d = (domain or "").strip().lower()
    d = d.replace("http://", "").replace("https://", "")
    d = d.split("/")[0]
    if d.startswith("www."):
        d = d[4:]
    return d

def extract_hostname(url: str) -> str | None:
    try:
        p = urlparse(url)
        host = (p.hostname or "").lower()
        if host.startswith("www."):
            host = host[4:]
        return host or None
    except Exception:
        return None

def _matches(rule_domain: str, host: str, include_subdomains: bool) -> bool:
    if host == rule_domain:
        return True
    if include_subdomains and host.endswith("." + rule_domain):
        return True
    return False


def _is_subdomain(child: str, parent: str) -> bool:
    if child == parent:
        return True
    return child.endswith("." + parent)


def _format_conflict(code: str, domain: str) -> str:
    if code == "RULE_EXISTS":
        return code
    return f"{code}:{domain}"


async def _find_conflict(
    s,
    *,
    user_id: int,
    domain: str,
    include_subdomains: bool,
    exclude_rule_id: int | None = None,
) -> str | None:
    res = await s.execute(select(DomainRule).where(DomainRule.user_id == user_id))
    for rule in res.scalars().all():
        if exclude_rule_id is not None and int(getattr(rule, "id", 0)) == int(exclude_rule_id):
            continue
        rule_domain = normalize_domain(getattr(rule, "domain", "") or "")
        if not rule_domain:
            continue
        if rule_domain == domain:
            return _format_conflict("RULE_EXISTS", rule_domain)
        if include_subdomains and _is_subdomain(rule_domain, domain):
            return _format_conflict("RULE_CONFLICT", rule_domain)
        if bool(getattr(rule, "include_subdomains", False)) and _is_subdomain(domain, rule_domain):
            return _format_conflict("RULE_CONFLICT", rule_domain)
    return None

async def ensure_unsorted_domain() -> Domain:
    async with SessionLocal() as s:
        res = await s.execute(select(Domain).where(Domain.slug == SYSTEM_UNSORTED_SLUG))
        domain = res.scalar_one_or_none()
        if domain:
            if not domain.is_system or domain.domain != SYSTEM_UNSORTED_NAME:
                await s.execute(
                    update(Domain)
                    .where(Domain.id == domain.id)
                    .values(domain=SYSTEM_UNSORTED_NAME, is_system=True)
                )
                await s.commit()
                res2 = await s.execute(select(Domain).where(Domain.id == domain.id))
                return res2.scalar_one()
            return domain

        domain = Domain(domain=SYSTEM_UNSORTED_NAME, slug=SYSTEM_UNSORTED_SLUG, is_system=True)
        s.add(domain)
        await s.commit()
        await s.refresh(domain)
        return domain

async def list_rules(user_id: int) -> list[DomainRule]:
    async with SessionLocal() as s:
        res = await s.execute(select(DomainRule).where(DomainRule.user_id == user_id).order_by(DomainRule.created_at.desc()))
        return list(res.scalars().all())

async def create_rule(user_id: int, domain: str, mode: str, tag_name: str, include_subdomains: bool, is_pinned: bool) -> DomainRule:
    d = normalize_domain(domain)
    if not d or "." not in d:
        raise ValueError("invalid domain")

    tag = tag_name.strip()
    if not tag:
        raise ValueError("tag_name required")
    if not tag.startswith("#"):
        tag = "#" + tag
    if len(tag) > 32:
        raise ValueError("tag too long")

    async with SessionLocal() as s:
        conflict = await _find_conflict(s, user_id=user_id, domain=d, include_subdomains=bool(include_subdomains))
        if conflict:
            raise ValueError(conflict)
        r = DomainRule(
            user_id=user_id,
            domain=d,
            mode=mode,
            tag_name=tag,
            include_subdomains=bool(include_subdomains),
            is_pinned=bool(is_pinned),
        )
        s.add(r)
        await s.commit()
        await s.refresh(r)
        return r

async def update_rule(user_id: int, rule_id: int, fields: dict) -> DomainRule:
    allowed = {"domain","mode","tag_name","include_subdomains","is_pinned"}
    patch = {k: v for k, v in fields.items() if k in allowed}
    if "domain" in patch:
        patch["domain"] = normalize_domain(patch["domain"])
    if "tag_name" in patch:
        t = str(patch["tag_name"]).strip()
        if not t.startswith("#"):
            t = "#" + t
        patch["tag_name"] = t

    async with SessionLocal() as s:
        res = await s.execute(select(DomainRule).where(DomainRule.id == rule_id, DomainRule.user_id == user_id))
        r = res.scalar_one()
        if patch:
            next_domain = patch.get("domain", r.domain)
            next_domain = normalize_domain(next_domain or "")
            next_include = bool(patch.get("include_subdomains", r.include_subdomains))
            if not next_domain or "." not in next_domain:
                raise ValueError("invalid domain")
            conflict = await _find_conflict(
                s,
                user_id=user_id,
                domain=next_domain,
                include_subdomains=next_include,
                exclude_rule_id=rule_id,
            )
            if conflict:
                raise ValueError(conflict)
            await s.execute(update(DomainRule).where(DomainRule.id == rule_id, DomainRule.user_id == user_id).values(**patch))
            await s.commit()
            res2 = await s.execute(select(DomainRule).where(DomainRule.id == rule_id, DomainRule.user_id == user_id))
            r = res2.scalar_one()
        return r

async def delete_rule(user_id: int, rule_id: int) -> None:
    async with SessionLocal() as s:
        await s.execute(delete(DomainRule).where(DomainRule.id == rule_id, DomainRule.user_id == user_id))
        await s.commit()

async def match_rule(user_id: int, url: str) -> DomainRule | None:
    host = extract_hostname(url)
    if not host:
        return None
    async with SessionLocal() as s:
        res = await s.execute(select(DomainRule).where(DomainRule.user_id == user_id))
        rules = list(res.scalars().all())

    # Longest domain wins (more specific)
    rules.sort(key=lambda r: len(r.domain), reverse=True)
    for r in rules:
        if _matches(r.domain, host, bool(r.include_subdomains)):
            return r
    return None
