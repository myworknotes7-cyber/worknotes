from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, StreamingResponse
from datetime import date
import os
import httpx
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from worknotes.api.deps import current_user_id, get_file_source
from worknotes.core.settings import settings
from worknotes.db.session import SessionLocal
from worknotes.db.models import Note
from worknotes.schemas import (
    NotesListResponse, NoteOut, NotePatchBody, BulkActionBody, BulkActionResult,
    PinToggleResponse, OkResponse, MoveNoteToFolderBody,
)
from worknotes.services.note_service import (
    list_notes_filtered, note_to_out, replace_note_tags, move_note_to_folder,
    bulk_archive_notes, bulk_add_tag, toggle_pin, archive_note, unarchive_note,
    delete_note, restore_note,
)
from worknotes.services.billing_service import is_pro
from worknotes.services.file_source import FileSourceError

router = APIRouter()


async def _stream_telegram_file(file_id: str):
    token = os.getenv("BOT_TOKEN", settings.bot_token)
    if not token:
        raise HTTPException(status_code=500, detail="BOT_TOKEN is required")
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"https://api.telegram.org/bot{token}/getFile",
            params={"file_id": file_id},
            timeout=20,
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail="TELEGRAM_GETFILE_FAILED")
        payload = resp.json()
        file_path = payload.get("result", {}).get("file_path")
        if not file_path:
            raise HTTPException(status_code=502, detail="TELEGRAM_FILE_PATH_MISSING")

        async with client.stream(
            "GET",
            f"https://api.telegram.org/file/bot{token}/{file_path}",
            timeout=None,
        ) as stream:
            async for chunk in stream.aiter_bytes():
                yield chunk


@router.get("/api/files/{note_id}/download")
async def api_note_file_download(note_id: int, request: Request, user_id: int = Depends(current_user_id)):
    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.id == note_id, Note.user_id == user_id))
        note = res.scalar_one_or_none()
    if not note or not note.file_id:
        raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")

    filename = note.file_name or "file"
    media_type = note.mime or "application/octet-stream"

    source = (settings.file_source or "").strip().lower() or "mock"
    if source == "mock":
        fs = get_file_source(request)
        try:
            meta = fs.get_meta(note.file_id)
        except FileSourceError:
            raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")
        path = meta.get("path")
        if not path:
            raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")
        return FileResponse(
            str(path),
            media_type=media_type or meta.get("mime") or "application/octet-stream",
            filename=filename or meta.get("file_name") or "file",
        )

    if source == "telegram":
        return StreamingResponse(
            _stream_telegram_file(note.file_id),
            media_type=media_type,
            headers={"Content-Disposition": f'inline; filename="{filename}"'},
        )

    raise HTTPException(status_code=400, detail="FILE_SOURCE_UNSUPPORTED")


# --- Manual inbox flow: list + patch tags ---
@router.get("/api/notes", response_model=NotesListResponse)
async def api_notes_list(
    box: str = "inbox",
    page: int = 1,
    page_size: int = 20,
    tag: str | None = None,

    # New filters (all optional, backward-compatible)
    q: str | None = None,
    tags: str | None = None,        # CSV: dev,work (can be with or without '#')
    domains: str | None = None,     # CSV: youtube.com,github.com (substring match in url/text)
    folder_id: int | None = None,
    status: str | None = None,      # inbox|active|archived|deleted|all (status has priority over box)
    created_from: date | None = None,
    created_to: date | None = None,
    pinned: bool | None = None,

    user_id: int = Depends(current_user_id),
):
    """Universal notes list for UI (page-based).

    MVP usage:
    - /api/notes?box=inbox -> untagged active notes
    - /api/notes?tag=#doc -> notes by tag
    """
    page = max(1, int(page))
    page_size = max(1, min(int(page_size), 50))
    offset = (page - 1) * page_size

    try:
        pg = await list_notes_filtered(
            user_id,
            box=box,
            status=status,
            tag=tag,
            tags=tags,
            domains=domains,
            folder_id=folder_id,
            q=q,
            created_from=created_from,
            created_to=created_to,
            pinned=pinned,
            limit=page_size,
            offset=offset,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return NotesListResponse(items=pg.items, total=pg.total, page=page, page_size=page_size)


@router.get("/api/notes/{note_id}", response_model=NoteOut)
async def api_note_get(note_id: int, user_id: int = Depends(current_user_id)):
    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.user_id == user_id, Note.id == note_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one_or_none()
    if not note:
        raise HTTPException(status_code=404, detail="not found")
    return note_to_out(note)


@router.patch("/api/notes/{note_id}", response_model=NoteOut)
async def api_note_patch(note_id: int, body: NotePatchBody, user_id: int = Depends(current_user_id)):
    """Replace note tags (manual sorting).

    This is intentionally a *replace* operation (not add/remove) to make UI simple.
    """
    try:
        note = await replace_note_tags(user_id, note_id, body.tags)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return note_to_out(note)


@router.post("/api/notes/{note_id}/move-to-folder", response_model=NoteOut)
async def api_note_move_to_folder(
    note_id: int,
    body: MoveNoteToFolderBody,
    user_id: int = Depends(current_user_id),
):
    try:
        await move_note_to_folder(user_id, note_id, body.folder_id)
    except ValueError as e:
        detail = str(e)
        if detail == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)

    async with SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.user_id == user_id, Note.id == note_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one_or_none()
    if not note:
        raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
    return note_to_out(note)


@router.post("/api/notes/bulk", response_model=BulkActionResult)
async def api_notes_bulk(body: BulkActionBody, user_id: int = Depends(current_user_id)):
    user_is_pro = await is_pro(user_id)
    if not user_is_pro:
        raise HTTPException(status_code=402, detail="PRO_REQUIRED_BULK_ACTIONS")
    if len(body.note_ids) > 200:
        raise HTTPException(status_code=400, detail="TOO_MANY_NOTE_IDS")

    try:
        if body.action == "archive":
            updated = await bulk_archive_notes(user_id, body.note_ids)
        elif body.action == "add_tag":
            if not body.tag_name:
                raise HTTPException(status_code=400, detail="tag_name required")
            updated = await bulk_add_tag(user_id, body.note_ids, body.tag_name)
        else:
            raise HTTPException(status_code=400, detail="unknown action")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return BulkActionResult(ok=True, updated=updated)


@router.post("/api/notes/{note_id}/pin/toggle", response_model=PinToggleResponse)
async def api_pin_toggle(note_id: int, user_id: int = Depends(current_user_id)):
    return PinToggleResponse(is_pinned=await toggle_pin(user_id, note_id))


@router.post("/api/notes/{note_id}/archive", response_model=OkResponse)
async def api_archive(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await archive_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
    return OkResponse(ok=True)


@router.post("/api/notes/{note_id}/unarchive", response_model=OkResponse)
async def api_unarchive(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await unarchive_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
    return OkResponse(ok=True)


@router.delete("/api/notes/{note_id}", response_model=OkResponse)
async def api_delete(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await delete_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
    return OkResponse(ok=True)


@router.post("/api/notes/{note_id}/restore", response_model=OkResponse)
async def api_restore(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await restore_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
    return OkResponse(ok=True)
