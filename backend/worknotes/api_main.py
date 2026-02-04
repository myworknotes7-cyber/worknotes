from fastapi import FastAPI, Depends, HTTPException, Request, Query, Response
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from datetime import date
import httpx
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from worknotes.core.settings import settings
from worknotes.db.init_db import init_db
from worknotes.db.session import engine, SessionLocal
from worknotes.db.fts5 import ensure_notes_fts5_async, rebuild_notes_fts5_async
from worknotes.core.security import verify_telegram_webapp_init_data, issue_jwt, decode_jwt
from worknotes.schemas import (
    AuthResponse, InboxNextResponse, InboxCountResponse,
    NoteOut,
    TagOut, AddTagBody, RemoveTagBody, PinToggleResponse, OkResponse, DeleteAllResponse,
    UserRules, AutoSortStats, AutoSortPreviewBody, AutoSortPreviewResponse, AutoSortApplyBody, AutoSortApplyResponse,
    AutoSortResolveApplyBody, AutoSortResolveApplyResponse, AutoSortIgnoreBody, AutoSortIgnoreBulkBody,
    AutoSortUndoBody, AutoSortUndoResponse, AutoSortQuickApplyResponse,
    AutoSortIgnoreBulkResponse,
    BoxesSummary, NotesPage, NotesListResponse, NotePatchBody,
    DomainRuleIn, DomainRuleOut, FileKindRuleIn, FileKindRuleOut,
    ObservedPatternTarget,
    ObservedPatternSuggestion,
    PinnedDomainFolder, SubscriptionOut, CheckoutLinksOut, BulkActionBody, BulkActionResult, SeedStats,
    SeedE2EResponse,
    DocMetaOut, DocContentResponse, DocContentUpdateBody, DocContentUpdateResponse,
    UserFoldersResponse, UserFolderOut, CreateFolderBody, RenameFolderBody, DeleteFolderResponse,
    UserDocsResponse, UserDocListItem, CreateUserDocBody, CreateUserDocResponse,
    PatchUserDocBody, PatchUserDocResponse,
    NoteFolderOut, NoteFoldersResponse, CreateNoteFolderBody, PatchNoteFolderBody, NoteFolderDeleteResponse,
    MoveNoteToFolderBody
)
from worknotes.services.user_service import get_or_create_user_by_tg, get_user_rules, set_user_rules
from worknotes.services.domain_service import (
    list_rules as list_domain_rules,
    create_rule as create_domain_rule,
    update_rule as update_domain_rule,
    delete_rule as delete_domain_rule,
    ensure_unsorted_domain,
    normalize_domain,
    SYSTEM_UNSORTED_SLUG,
)
from worknotes.services.domain_service import list_rules as list_domain_rules
from worknotes.services.file_kind_rule_service import create_rule as create_file_kind_rule
from worknotes.services.billing_service import (
    get_subscription_out, is_pro,
    verify_tribute_signature, process_tribute_webhook
)
from worknotes.services.observed_patterns_service import (
    get_suggestion as get_observed_suggestion,
    accept_suggestion as accept_observed_suggestion,
    dismiss_suggestion as dismiss_observed_suggestion,
    suppress_suggestion as suppress_observed_suggestion,
    resolve_target_title,
)
from worknotes.dev.seed import seed_user, seed_e2e

from worknotes.services.note_service import (
    inbox_count, get_next_inbox_note, recent_tags, list_tags,
    add_tag_to_note, remove_tag_from_note,
    replace_note_tags,
    toggle_pin, archive_note, unarchive_note, delete_note, restore_note, purge_deleted,
    note_to_out, delete_all_user_data,
    boxes_summary, list_notes_by_box, list_notes_by_tag, bulk_archive_notes, bulk_add_tag, bulk_remove_tag, list_notes_filtered,
    move_note_to_folder
)

from worknotes.db.models import Note, Tag
from worknotes.services.file_source import build_file_source, FileSourceError
from worknotes.services.pdf_cache import PdfCache, PdfCacheTooLarge
from worknotes.services.docs_service import (
    get_doc as get_doc_record,
    ensure_doc_size,
    get_doc_content as get_doc_content_service,
    update_doc_content as update_doc_content_service,
)
from worknotes.services.user_text_docs_service import (
    list_folders as list_user_doc_folders,
    create_folder as create_user_doc_folder,
    rename_folder as rename_user_doc_folder,
    delete_folder as delete_user_doc_folder,
    list_user_text_docs,
    create_user_text_doc,
    patch_user_text_doc,
    delete_user_text_doc,
)
from worknotes.services.note_folder_service import (
    list_folders as list_note_folders,
    create_folder as create_note_folder,
    patch_folder as patch_note_folder,
    delete_folder as delete_note_folder,
    count_folders as count_note_folders,
    FREE_MAX_FOLDERS,
)

from worknotes.services.note_service import replace_note_tags
from worknotes.services.autosort_service import (
    create_autosort_plan,
    apply_autosort_plan,
    resolve_autosort_apply,
    undo_autosort_run,
    quick_apply_autosort,
)
from worknotes.services.rule_matcher import match_note
from worknotes.api.routers import (
    system as system_router,
    auth as auth_router,
    dev as dev_router,
    docs as docs_router,
    folders as folders_router,
    inbox as inbox_router,
    notes as notes_router,
    tags as tags_router,
    rules as rules_router,
    patterns as patterns_router,
    billing as billing_router,
)




def _domain_limits(user_is_pro: bool) -> dict:
    if user_is_pro:
        return {"max_rules": 10_000, "allow_auto": True, "max_pinned": 10_000}
    # Free limits (MVP):
    return {"max_rules": 2, "allow_auto": False, "max_pinned": 1}

app = FastAPI(title="WorkNotes API", version="0.4.0")


@app.on_event("startup")
async def _startup():
    # Schema is expected to be migrated via Alembic before startup.
    await init_db()
    try:
        app.state.file_source = build_file_source()
    except Exception as e:
        app.state.file_source_error = str(e)


origins = [o.strip() for o in (settings.cors_allow_origins or "").split(",") if o.strip()]
if settings.dev_mode:
    origins += ["http://localhost:5173", "http://127.0.0.1:5173"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or (["*"] if settings.dev_mode else []),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(system_router.router)
app.include_router(auth_router.router)
app.include_router(dev_router.router)
app.include_router(docs_router.router)
app.include_router(folders_router.router)
app.include_router(inbox_router.router)
app.include_router(notes_router.router)
app.include_router(tags_router.router)
app.include_router(rules_router.router)
app.include_router(patterns_router.router)
app.include_router(billing_router.router)

bearer = HTTPBearer(auto_error=False)

async def current_user_id(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> int:
    if creds is None:
        raise HTTPException(status_code=401, detail="Missing token")
    try:
        return decode_jwt(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")


def _get_file_source():
    fs = getattr(app.state, "file_source", None)
    if fs is None:
        fs = build_file_source()
        app.state.file_source = fs
    return fs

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

@app.get("/api/tags/recent", response_model=list[TagOut])
async def api_recent_tags(limit: int = 10, user_id: int = Depends(current_user_id)):
    tags = await recent_tags(user_id, limit=min(max(limit, 1), 30))
    return [TagOut(id=t.id, name=t.name) for t in tags]

@app.get("/api/tags", response_model=dict)
async def api_tags(query: str | None = None, limit: int = 30, offset: int = 0, user_id: int = Depends(current_user_id)):
    limit = min(max(limit, 1), 50)
    offset = max(offset, 0)
    items, total = await list_tags(user_id, query=query, limit=limit, offset=offset)
    return {"items": [TagOut(id=t.id, name=t.name) for t in items], "total": total, "limit": limit, "offset": offset}

@app.get("/api/tags/{tag_id}/notes", response_model=NotesPage)
async def api_tag_notes(tag_id: int, limit: int = 20, offset: int = 0, user_id: int = Depends(current_user_id)):
    async with SessionLocal() as s:
        res = await s.execute(select(Tag).where(Tag.user_id == user_id, Tag.id == tag_id))
        tag = res.scalar_one_or_none()
    if not tag:
        raise HTTPException(status_code=404, detail="tag not found")
    return await list_notes_by_tag(user_id, tag.name, limit=limit, offset=offset)

@app.post("/api/notes/{note_id}/tags", response_model=OkResponse)
async def api_add_tag(note_id: int, body: AddTagBody, user_id: int = Depends(current_user_id)):
    try:
        await add_tag_to_note(user_id, note_id, body.tag_name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return OkResponse(ok=True)

@app.post("/api/notes/{note_id}/tags/remove", response_model=OkResponse)
async def api_remove_tag(note_id: int, body: RemoveTagBody, user_id: int = Depends(current_user_id)):
    try:
        await remove_tag_from_note(user_id, note_id, body.tag_name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return OkResponse(ok=True)

@app.post("/api/me/purge_deleted", response_model=dict)
async def api_purge_deleted(user_id: int = Depends(current_user_id)):
    cnt = await purge_deleted(user_id)
    return {"ok": True, "purged": cnt}

@app.post("/api/me/delete_all", response_model=DeleteAllResponse)
async def api_delete_all(user_id: int = Depends(current_user_id)):
    deleted = await delete_all_user_data(user_id)
    return DeleteAllResponse(ok=True, deleted=deleted)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("worknotes.api_main:app", host="0.0.0.0", port=8000, reload=False)
