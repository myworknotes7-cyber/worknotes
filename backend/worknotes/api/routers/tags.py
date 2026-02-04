from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select

from worknotes.api.deps import current_user_id
from worknotes.db.session import SessionLocal
from worknotes.db.models import Tag
from worknotes.schemas import TagOut, NotesPage, OkResponse, AddTagBody, RemoveTagBody
from worknotes.services.note_service import recent_tags, list_tags, list_notes_by_tag, add_tag_to_note, remove_tag_from_note

router = APIRouter()


@router.get("/api/tags/recent", response_model=list[TagOut])
async def api_recent_tags(limit: int = 10, user_id: int = Depends(current_user_id)):
    tags = await recent_tags(user_id, limit=min(max(limit, 1), 30))
    return [TagOut(id=t.id, name=t.name) for t in tags]


@router.get("/api/tags", response_model=dict)
async def api_tags(query: str | None = None, limit: int = 30, offset: int = 0, user_id: int = Depends(current_user_id)):
    limit = min(max(limit, 1), 50)
    offset = max(offset, 0)
    items, total = await list_tags(user_id, query=query, limit=limit, offset=offset)
    return {"items": [TagOut(id=t.id, name=t.name) for t in items], "total": total, "limit": limit, "offset": offset}


@router.get("/api/tags/{tag_id}/notes", response_model=NotesPage)
async def api_tag_notes(tag_id: int, limit: int = 20, offset: int = 0, user_id: int = Depends(current_user_id)):
    async with SessionLocal() as s:
        res = await s.execute(select(Tag).where(Tag.user_id == user_id, Tag.id == tag_id))
        tag = res.scalar_one_or_none()
    if not tag:
        raise HTTPException(status_code=404, detail="tag not found")
    return await list_notes_by_tag(user_id, tag.name, limit=limit, offset=offset)


@router.post("/api/notes/{note_id}/tags", response_model=OkResponse)
async def api_add_tag(note_id: int, body: AddTagBody, user_id: int = Depends(current_user_id)):
    try:
        await add_tag_to_note(user_id, note_id, body.tag_name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return OkResponse(ok=True)


@router.post("/api/notes/{note_id}/tags/remove", response_model=OkResponse)
async def api_remove_tag(note_id: int, body: RemoveTagBody, user_id: int = Depends(current_user_id)):
    try:
        await remove_tag_from_note(user_id, note_id, body.tag_name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return OkResponse(ok=True)
