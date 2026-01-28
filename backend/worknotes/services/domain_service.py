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
        existing = await s.execute(
            select(DomainRule).where(DomainRule.user_id == user_id, DomainRule.domain == d)
        )
        if existing.scalar_one_or_none():
            raise ValueError("RULE_EXISTS")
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
