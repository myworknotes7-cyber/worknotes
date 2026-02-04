from fastapi import APIRouter, Depends, HTTPException

from worknotes.api.deps import current_user_id
from worknotes.schemas import (
    InboxNextResponse, InboxCountResponse,
    AutoSortStats, AutoSortPreviewBody, AutoSortPreviewResponse, AutoSortApplyBody, AutoSortApplyResponse,
    AutoSortResolveApplyBody, AutoSortResolveApplyResponse, AutoSortIgnoreBody, AutoSortIgnoreBulkBody,
    AutoSortUndoBody, AutoSortUndoResponse, AutoSortQuickApplyResponse, AutoSortIgnoreBulkResponse,
    BoxesSummary, NotesPage, OkResponse,
)
from worknotes.services.note_service import (
    inbox_count, get_next_inbox_note, boxes_summary, list_notes_by_box, list_notes_by_tag,
    add_tag_to_note, remove_tag_from_note, bulk_add_tag, bulk_remove_tag, note_to_out,
)
from worknotes.services.autosort_service import (
    create_autosort_plan, apply_autosort_plan, resolve_autosort_apply, undo_autosort_run, quick_apply_autosort,
)
from worknotes.services.domain_service import list_rules as list_domain_rules
from worknotes.services.rule_matcher import match_note

router = APIRouter()


@router.get("/api/boxes/summary", response_model=BoxesSummary)
async def api_boxes_summary(user_id: int = Depends(current_user_id)):
    return await boxes_summary(user_id)


@router.get("/api/boxes/{box_id}", response_model=NotesPage)
async def api_box_list(box_id: str, limit: int = 20, offset: int = 0, user_id: int = Depends(current_user_id)):
    try:
        return await list_notes_by_box(user_id, box_id, limit=limit, offset=offset)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/api/boxes/tag/{tag_name}", response_model=NotesPage)
async def api_box_by_tag(tag_name: str, limit: int = 20, offset: int = 0, user_id: int = Depends(current_user_id)):
    return await list_notes_by_tag(user_id, tag_name, limit=limit, offset=offset)


@router.get("/api/inbox/count", response_model=InboxCountResponse)
async def api_inbox_count(user_id: int = Depends(current_user_id)):
    return InboxCountResponse(count=await inbox_count(user_id))


@router.get("/api/inbox/next", response_model=InboxNextResponse)
async def api_inbox_next(exclude: str | None = None, user_id: int = Depends(current_user_id)):
    exclude_ids: list[int] = []
    if exclude:
        for part in exclude.split(","):
            part = part.strip()
            if part.isdigit():
                exclude_ids.append(int(part))
    note = await get_next_inbox_note(user_id, exclude_ids=exclude_ids)
    remaining = await inbox_count(user_id)
    if note:
        suggested_tag = None
        suggested_domain = None
        # РїРѕРєР°Р·С‹РІР°РµРј РїСЂРµРґР»РѕР¶РµРЅРёРµ С‚РѕР»СЊРєРѕ РІ РёРЅР±РѕРєСЃРµ (РЅРµС‚ С‚РµРіРѕРІ) Рё РµСЃР»Рё РїСЂР°РІРёР»Рѕ СЂРµР¶РёРјР° suggest СЃРѕРІРїР°Р»Рѕ
        if note.text:
            rules = await list_domain_rules(user_id)
            matched = match_note(note, rules)
            if matched:
                rule = matched.rule
                if getattr(rule, "mode", None) == "suggest":
                    suggested_tag = getattr(rule, "tag_name", None)
                    suggested_domain = getattr(rule, "domain", None)
        return InboxNextResponse(
            note=note_to_out(note, suggested_tag=suggested_tag, suggested_domain=suggested_domain),
            remaining_count=remaining,
        )
    return InboxNextResponse(note=None, remaining_count=remaining)


@router.post("/api/inbox/auto_sort/preview", response_model=AutoSortPreviewResponse)
async def api_inbox_auto_sort_preview(
    body: AutoSortPreviewBody | None = None,
    include_ignored: bool | None = None,
    user_id: int = Depends(current_user_id),
):
    payload = body or AutoSortPreviewBody()
    use_include_ignored = include_ignored if include_ignored is not None else payload.include_ignored
    return await create_autosort_plan(
        user_id,
        payload.include_tagged,
        payload.limit,
        use_include_ignored,
        payload.offset,
    )


@router.post("/api/inbox/auto_sort/apply", response_model=AutoSortApplyResponse)
async def api_inbox_auto_sort_apply(
    body: AutoSortApplyBody,
    user_id: int = Depends(current_user_id),
):
    try:
        return await apply_autosort_plan(user_id, body.plan_id, body.note_ids, body.apply_needs_review)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/api/inbox/auto_sort/resolve_apply", response_model=AutoSortResolveApplyResponse)
async def api_inbox_auto_sort_resolve_apply(
    body: AutoSortResolveApplyBody,
    user_id: int = Depends(current_user_id),
):
    try:
        return await resolve_autosort_apply(
            user_id=user_id,
            note_id=body.note_id,
            chosen_domain=body.chosen_domain,
            chosen_rule_id=body.chosen_rule_id,
            apply_system_tags=body.apply_system_tags,
            remember_primary_domain=body.remember_primary_domain,
        )
    except KeyError as e:
        detail = e.args[0] if e.args else "not found"
        raise HTTPException(status_code=404, detail=detail)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/api/inbox/auto_sort/undo", response_model=AutoSortUndoResponse)
async def api_inbox_auto_sort_undo(
    body: AutoSortUndoBody | None = None,
    user_id: int = Depends(current_user_id),
):
    payload = body or AutoSortUndoBody()
    return await undo_autosort_run(user_id, payload.run_id)


@router.post("/api/inbox/auto_sort/ignore", response_model=OkResponse)
async def api_inbox_auto_sort_ignore(
    body: AutoSortIgnoreBody,
    user_id: int = Depends(current_user_id),
):
    try:
        if body.ignored:
            await add_tag_to_note(user_id, body.note_id, "autosort_ignored")
        else:
            await remove_tag_from_note(user_id, body.note_id, "autosort_ignored")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return OkResponse(ok=True)


@router.post("/api/inbox/auto_sort/ignore_bulk", response_model=AutoSortIgnoreBulkResponse)
async def api_inbox_auto_sort_ignore_bulk(
    body: AutoSortIgnoreBulkBody,
    user_id: int = Depends(current_user_id),
):
    try:
        if body.ignored:
            updated = await bulk_add_tag(user_id, body.note_ids, "autosort_ignored")
        else:
            updated = await bulk_remove_tag(user_id, body.note_ids, "autosort_ignored")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return AutoSortIgnoreBulkResponse(ok=True, updated_count=int(updated or 0))


@router.post("/api/inbox/auto_sort", response_model=AutoSortQuickApplyResponse)
async def api_inbox_auto_sort(user_id: int = Depends(current_user_id)):
    return await quick_apply_autosort(user_id)
