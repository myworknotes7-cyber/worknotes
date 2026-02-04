from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func

from worknotes.api.deps import current_user_id
from worknotes.schemas import DomainRuleIn, DomainRuleOut, FileKindRuleIn, FileKindRuleOut, OkResponse, UserRules, PinnedDomainFolder
from worknotes.services.user_service import get_user_rules, set_user_rules
from worknotes.services.domain_service import (
    list_rules as list_domain_rules,
    create_rule as create_domain_rule,
    update_rule as update_domain_rule,
    delete_rule as delete_domain_rule,
    ensure_unsorted_domain,
    normalize_domain,
    SYSTEM_UNSORTED_SLUG,
)
from worknotes.services.file_kind_rule_service import create_rule as create_file_kind_rule
from worknotes.services.billing_service import is_pro
from worknotes.db.session import SessionLocal
from worknotes.db.models import Note, Tag

router = APIRouter()


def _domain_limits(user_is_pro: bool) -> dict:
    if user_is_pro:
        return {"max_rules": 10_000, "allow_auto": True, "max_pinned": 10_000}
    # Free limits (MVP):
    return {"max_rules": 2, "allow_auto": False, "max_pinned": 1}


@router.get("/api/me/domain_rules", response_model=list[DomainRuleOut])
async def api_list_domain_rules(user_id: int = Depends(current_user_id)):
    rules = await list_domain_rules(user_id)
    return [
        DomainRuleOut(
            id=r.id,
            domain=r.domain,
            mode=r.mode,  # type: ignore
            tag_name=r.tag_name,
            include_subdomains=bool(r.include_subdomains),
            is_pinned=bool(r.is_pinned),
            created_at=r.created_at.isoformat(),
        )
        for r in rules
    ]


@router.post("/api/me/domain_rules", response_model=DomainRuleOut)
async def api_create_domain_rule(body: DomainRuleIn, user_id: int = Depends(current_user_id)):
    user_is_pro = await is_pro(user_id)
    limits = _domain_limits(user_is_pro)

    # Free: ограничиваем количество правил и запрещаем auto-режим
    existing = await list_domain_rules(user_id)
    if len(existing) >= limits["max_rules"]:
        raise HTTPException(status_code=402, detail="PRO_REQUIRED_MORE_DOMAIN_RULES")
    if body.mode == "auto" and not limits["allow_auto"]:
        raise HTTPException(status_code=402, detail="PRO_REQUIRED_DOMAIN_AUTO")

    # Free: ограничиваем закрепление на Home
    if body.is_pinned:
        pinned_count = sum(1 for r in existing if bool(getattr(r, "is_pinned", False)))
        if pinned_count >= limits["max_pinned"]:
            raise HTTPException(status_code=402, detail="PRO_REQUIRED_MORE_PINNED_DOMAINS")

    try:
        r = await create_domain_rule(
            user_id=user_id,
            domain=body.domain,
            mode=body.mode,
            tag_name=body.tag_name,
            include_subdomains=body.include_subdomains,
            is_pinned=body.is_pinned,
        )
    except Exception as e:
        detail = str(e)
        if detail == "RULE_EXISTS" or detail.startswith("RULE_CONFLICT"):
            raise HTTPException(status_code=409, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return DomainRuleOut(
        id=r.id,
        domain=r.domain,
        mode=r.mode,  # type: ignore
        tag_name=r.tag_name,
        include_subdomains=bool(r.include_subdomains),
        is_pinned=bool(r.is_pinned),
        created_at=r.created_at.isoformat(),
    )


@router.put("/api/me/domain_rules/{rule_id}", response_model=DomainRuleOut)
async def api_update_domain_rule(rule_id: int, body: DomainRuleIn, user_id: int = Depends(current_user_id)):
    user_is_pro = await is_pro(user_id)
    limits = _domain_limits(user_is_pro)

    # current state for pinned-limit checks
    existing = await list_domain_rules(user_id)
    current = next((r for r in existing if int(getattr(r, "id", 0)) == int(rule_id)), None)

    if body.mode == "auto" and not limits["allow_auto"]:
        raise HTTPException(status_code=402, detail="PRO_REQUIRED_DOMAIN_AUTO")

    if body.is_pinned and (not current or not bool(getattr(current, "is_pinned", False))):
        pinned_count = sum(1 for r in existing if bool(getattr(r, "is_pinned", False)))
        if pinned_count >= limits["max_pinned"]:
            raise HTTPException(status_code=402, detail="PRO_REQUIRED_MORE_PINNED_DOMAINS")

    try:
        r = await update_domain_rule(user_id, rule_id, body.model_dump())
    except Exception as e:
        detail = str(e)
        if detail == "RULE_EXISTS" or detail.startswith("RULE_CONFLICT"):
            raise HTTPException(status_code=409, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return DomainRuleOut(
        id=r.id,
        domain=r.domain,
        mode=r.mode,  # type: ignore
        tag_name=r.tag_name,
        include_subdomains=bool(r.include_subdomains),
        is_pinned=bool(r.is_pinned),
        created_at=r.created_at.isoformat(),
    )


@router.delete("/api/me/domain_rules/{rule_id}", response_model=OkResponse)
async def api_delete_domain_rule(rule_id: int, user_id: int = Depends(current_user_id)):
    await delete_domain_rule(user_id, rule_id)
    return OkResponse(ok=True)


@router.post("/api/me/file_kind_rules", response_model=FileKindRuleOut)
async def api_create_file_kind_rule(body: FileKindRuleIn, user_id: int = Depends(current_user_id)):
    try:
        rule = await create_file_kind_rule(user_id, body.file_kind, body.action, body.target_id)
    except ValueError as e:
        detail = str(e)
        if detail == "RULE_EXISTS" or detail.startswith("RULE_CONFLICT"):
            raise HTTPException(status_code=409, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return FileKindRuleOut(
        id=rule.id,
        file_kind=rule.file_kind,
        action=rule.action,
        target_id=rule.target_id,
        created_at=rule.created_at.isoformat(),
    )


@router.get("/api/domain_rules", response_model=list[DomainRuleOut])
async def api_list_domain_rules_alias(user_id: int = Depends(current_user_id)):
    return await api_list_domain_rules(user_id)


@router.post("/api/domain_rules", response_model=DomainRuleOut)
async def api_create_domain_rule_alias(body: DomainRuleIn, user_id: int = Depends(current_user_id)):
    return await api_create_domain_rule(body, user_id)


@router.patch("/api/domain_rules/{rule_id}", response_model=DomainRuleOut)
async def api_update_domain_rule_alias(rule_id: int, body: DomainRuleIn, user_id: int = Depends(current_user_id)):
    return await api_update_domain_rule(rule_id, body, user_id)


@router.delete("/api/domain_rules/{rule_id}", response_model=OkResponse)
async def api_delete_domain_rule_alias(rule_id: int, user_id: int = Depends(current_user_id)):
    return await api_delete_domain_rule(rule_id, user_id)


@router.get("/api/domains/pinned", response_model=list[PinnedDomainFolder])
async def api_pinned_domains(user_id: int = Depends(current_user_id)):
    rules = await list_domain_rules(user_id)
    pinned = [r for r in rules if bool(r.is_pinned)]
    # count via boxes API by tag_name
    out: list[PinnedDomainFolder] = []
    async with SessionLocal() as s:
        for r in pinned[:20]:
            q = select(func.count()).select_from(Note).where(
                Note.user_id == user_id,
                Note.status.in_(("active", "processing")),
                Note.tags.any(Tag.name == r.tag_name),
            )
            cnt = int((await s.execute(q)).scalar_one())
            out.append(PinnedDomainFolder(id=r.id, domain=r.domain, tag_name=r.tag_name, count=cnt))
    out.sort(key=lambda x: x.count, reverse=True)
    return out


@router.get("/api/domains", response_model=list[str])
async def api_domains(user_id: int = Depends(current_user_id)):
    await ensure_unsorted_domain()
    rules = await list_domain_rules(user_id)
    unique: dict[str, None] = {}
    for r in rules:
        d = normalize_domain(r.domain or "")
        if not d:
            continue
        if d.lower().startswith("conflict-"):
            continue
        unique[d] = None

    domains = [d for d in unique.keys() if d != SYSTEM_UNSORTED_SLUG]
    domains.sort()
    return [SYSTEM_UNSORTED_SLUG, *domains]


@router.get("/api/me/rules", response_model=UserRules)
async def api_get_rules(user_id: int = Depends(current_user_id)):
    return UserRules(**(await get_user_rules(user_id)))


@router.put("/api/me/rules", response_model=UserRules)
async def api_set_rules(body: UserRules, user_id: int = Depends(current_user_id)):
    merged = await set_user_rules(user_id, body.model_dump())
    return UserRules(**merged)
