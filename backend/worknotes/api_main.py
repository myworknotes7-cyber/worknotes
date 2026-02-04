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

@app.get("/api/health")
async def health():
    return {"ok": True}

@app.post("/api/auth/telegram-webapp", response_model=AuthResponse)
async def auth_telegram_webapp(payload: dict):
    init_data = payload.get("init_data")
    if not init_data:
        raise HTTPException(status_code=400, detail="init_data required")

    try:
        data = verify_telegram_webapp_init_data(init_data, settings.bot_token)
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"auth failed: {e}")

    user_raw = data.get("user")
    if not user_raw:
        raise HTTPException(status_code=400, detail="user missing in init_data")

    import json
    user_obj = json.loads(user_raw)
    tg_user_id = int(user_obj["id"])
    locale = user_obj.get("language_code", "ru")

    u = await get_or_create_user_by_tg(tg_user_id, locale)
    token = issue_jwt(u.id)
    return AuthResponse(access_token=token, user={"id": u.id, "locale": u.locale})

@app.post("/api/dev/token", response_model=AuthResponse)
async def dev_token(tg_user_id: int = Query(default=0)):
    if not settings.dev_mode:
        raise HTTPException(status_code=404, detail="Not found")
    tg_id = int(tg_user_id) if tg_user_id else 999000111
    try:
        u = await get_or_create_user_by_tg(tg_id, "ru")
        token = issue_jwt(u.id)
        return AuthResponse(access_token=token, user={"id": u.id, "locale": u.locale})
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"DEV_TOKEN_FAILED: {e}")

@app.post("/api/dev/seed", response_model=SeedStats)
async def dev_seed(
    reset: bool = Query(default=False),
    dataset: str = Query(default=""),
    user_id: int = Depends(current_user_id),
):
    if not settings.dev_mode:
        raise HTTPException(status_code=404, detail="Not found")
    ds = dataset.strip() or None
    stats = await seed_user(user_id, reset=reset, dataset=ds)
    return stats


@app.post("/api/dev/seed_e2e", response_model=SeedE2EResponse)
async def dev_seed_e2e(
    user_id: int = Depends(current_user_id),
):
    if not settings.dev_mode:
        raise HTTPException(status_code=404, detail="Not found")
    return await seed_e2e(user_id, reset=True)


@app.get("/api/docs/{doc_id}", response_model=DocMetaOut)
async def api_doc_meta(doc_id: int, user_id: int = Depends(current_user_id)):
    doc = await get_doc_record(user_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="not found")
    try:
        doc = await ensure_doc_size(doc, _get_file_source())
    except FileSourceError:
        pass
    return DocMetaOut(
        id=doc.id,
        title=doc.title,
        kind=doc.kind,  # type: ignore
        mime=doc.mime,
        updated_at=doc.updated_at.isoformat(),
        tg_file_id=doc.tg_file_id,
        has_local_content=doc.content is not None,
        size_bytes=doc.size_bytes,
        folder_id=getattr(doc, "folder_id", None),
    )


@app.get("/api/docs/{doc_id}/pdf")
async def api_doc_pdf(doc_id: int, user_id: int = Depends(current_user_id)):
    doc = await get_doc_record(user_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="not found")
    if doc.mime != "application/pdf":
        raise HTTPException(status_code=400, detail="NOT_PDF")
    if not doc.tg_file_id:
        raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")

    file_source = _get_file_source()
    cache = PdfCache()
    cached = await cache.get(doc.tg_file_id)
    if cached:
        return FileResponse(str(cached), media_type="application/pdf")

    try:
        meta = file_source.get_meta(doc.tg_file_id)
        stream = file_source.open_stream(doc.tg_file_id)
    except FileSourceError:
        raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")

    try:
        path = await cache.put(doc.tg_file_id, stream, meta.get("size_bytes"))
    except PdfCacheTooLarge:
        raise HTTPException(status_code=413, detail="PDF_TOO_LARGE")
    finally:
        try:
            stream.close()
        except Exception:
            pass

    return FileResponse(str(path), media_type="application/pdf")


@app.get("/api/files/{note_id}/download")
async def api_note_file_download(note_id: int, user_id: int = Depends(current_user_id)):
    async with SessionLocal() as s:
        res = await s.execute(select(Note).where(Note.id == note_id, Note.user_id == user_id))
        note = res.scalar_one_or_none()
    if not note or not note.file_id:
        raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")

    filename = note.file_name or "file"
    media_type = note.mime or "application/octet-stream"

    source = (settings.file_source or "").strip().lower() or "mock"
    if source == "mock":
        fs = _get_file_source()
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


@app.get("/api/docs/{doc_id}/content", response_model=DocContentResponse)
async def api_doc_content(doc_id: int, user_id: int = Depends(current_user_id)):
    try:
        payload = await get_doc_content_service(user_id, doc_id, _get_file_source())
    except FileSourceError:
        raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")
    except ValueError as e:
        if str(e) == "DOC_NOT_FOUND":
            raise HTTPException(status_code=404, detail="not found")
        raise
    return DocContentResponse(**payload)


@app.put("/api/docs/{doc_id}/content", response_model=DocContentUpdateResponse)
async def api_doc_content_put(
    doc_id: int,
    body: DocContentUpdateBody,
    user_id: int = Depends(current_user_id),
):
    if body.content_version is not None and body.version is not None:
        if body.content_version != body.version:
            raise HTTPException(status_code=409, detail="ALIAS_VERSION_CONFLICT")
    try:
        payload = await update_doc_content_service(user_id, doc_id, body.content, body.version)
    except ValueError as e:
        detail = str(e)
        if detail == "DOC_NOT_FOUND":
            raise HTTPException(status_code=404, detail="not found")
        if detail == "DOC_NOT_TEXT":
            raise HTTPException(status_code=400, detail="NOT_TEXT")
        if detail == "VERSION_MISMATCH":
            raise HTTPException(status_code=409, detail="VERSION_MISMATCH")
        if detail == "CONTENT_TOO_LARGE":
            raise HTTPException(status_code=413, detail="CONTENT_TOO_LARGE")
        raise
    return DocContentUpdateResponse(**payload)


@app.get("/api/user-folders", response_model=UserFoldersResponse)
async def api_user_folders(user_id: int = Depends(current_user_id)):
    folders = await list_user_doc_folders(user_id)
    return UserFoldersResponse(
        items=[
            UserFolderOut(id=f.id, name=f.name, sort_order=f.sort_order)
            for f in folders
        ]
    )


@app.post("/api/user-folders", response_model=UserFolderOut)
async def api_user_folders_create(
    body: CreateFolderBody,
    user_id: int = Depends(current_user_id),
):
    try:
        folder = await create_user_doc_folder(user_id, body.name)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        if detail == "FOLDER_NAME_EMPTY":
            raise HTTPException(status_code=400, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return UserFolderOut(id=folder.id, name=folder.name, sort_order=folder.sort_order)


@app.patch("/api/user-folders/{folder_id}", response_model=UserFolderOut)
async def api_user_folders_rename(
    folder_id: int,
    body: RenameFolderBody,
    user_id: int = Depends(current_user_id),
):
    try:
        folder = await rename_user_doc_folder(user_id, folder_id, body.name)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        if detail == "FOLDER_NAME_EMPTY":
            raise HTTPException(status_code=400, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return UserFolderOut(id=folder.id, name=folder.name, sort_order=folder.sort_order)


@app.delete("/api/user-folders/{folder_id}", response_model=DeleteFolderResponse)
async def api_user_folders_delete(
    folder_id: int,
    user_id: int = Depends(current_user_id),
):
    try:
        unassigned = await delete_user_doc_folder(user_id, folder_id)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return DeleteFolderResponse(ok=True, unassigned_docs=unassigned)


@app.get("/api/folders", response_model=NoteFoldersResponse)
async def api_note_folders(user_id: int = Depends(current_user_id)):
    folders = await list_note_folders(user_id)
    return NoteFoldersResponse(
        items=[
            NoteFolderOut(
                id=f.id,
                name=f.name,
                matcher_type=f.matcher_type,  # type: ignore
                matcher_value=f.matcher_value,
                created_at=f.created_at.isoformat(),
            )
            for f in folders
        ]
    )


@app.post("/api/folders", response_model=NoteFolderOut)
async def api_note_folders_create(
    body: CreateNoteFolderBody,
    user_id: int = Depends(current_user_id),
):
    user_is_pro = await is_pro(user_id)
    if not user_is_pro:
        count = await count_note_folders(user_id)
        if count >= FREE_MAX_FOLDERS:
            raise HTTPException(status_code=403, detail="FREE_FOLDER_LIMIT")
    try:
        folder = await create_note_folder(user_id, body.name, body.matcher_type, body.matcher_value)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return NoteFolderOut(
        id=folder.id,
        name=folder.name,
        matcher_type=folder.matcher_type,  # type: ignore
        matcher_value=folder.matcher_value,
        created_at=folder.created_at.isoformat(),
    )


@app.patch("/api/folders/{folder_id}", response_model=NoteFolderOut)
async def api_note_folders_patch(
    folder_id: int,
    body: PatchNoteFolderBody,
    user_id: int = Depends(current_user_id),
):
    try:
        folder = await patch_note_folder(
            user_id,
            folder_id,
            name=body.name,
            matcher_type=body.matcher_type,
            matcher_value=body.matcher_value,
        )
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return NoteFolderOut(
        id=folder.id,
        name=folder.name,
        matcher_type=folder.matcher_type,  # type: ignore
        matcher_value=folder.matcher_value,
        created_at=folder.created_at.isoformat(),
    )


@app.delete("/api/folders/{folder_id}", response_model=NoteFolderDeleteResponse)
async def api_note_folders_delete(
    folder_id: int,
    user_id: int = Depends(current_user_id),
):
    try:
        unassigned = await delete_note_folder(user_id, folder_id)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return NoteFolderDeleteResponse(ok=True, unassigned_notes=unassigned)


@app.get("/api/user-docs", response_model=UserDocsResponse)
async def api_user_docs(
    folder_id: int | None = Query(default=None),
    q: str | None = Query(default=None),
    page: int = Query(default=1),
    page_size: int = Query(default=50),
    user_id: int = Depends(current_user_id),
):
    try:
        items, total = await list_user_text_docs(user_id, folder_id, q, page, page_size)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_ID_INVALID":
            raise HTTPException(status_code=400, detail=detail)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)

    return UserDocsResponse(
        items=[
            UserDocListItem(
                id=d.id,
                title=d.title,
                mime=d.mime,
                updated_at=d.updated_at.isoformat(),
                folder_id=d.folder_id,
            )
            for d in items
        ],
        total=total,
    )


@app.post("/api/user-docs", response_model=CreateUserDocResponse)
async def api_user_docs_create(
    body: CreateUserDocBody,
    user_id: int = Depends(current_user_id),
):
    mime = "text/markdown" if body.format == "md" else "text/plain"
    try:
        doc = await create_user_text_doc(
            user_id=user_id,
            title=body.title,
            mime=mime,
            content="",
            folder_id=body.folder_id,
        )
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        if detail in {"DOC_INVALID_MIME", "DOC_TITLE_EMPTY"}:
            raise HTTPException(status_code=400, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return CreateUserDocResponse(id=int(doc.id))


@app.patch("/api/user-docs/{doc_id}", response_model=PatchUserDocResponse)
async def api_user_docs_patch(
    doc_id: int,
    body: PatchUserDocBody,
    user_id: int = Depends(current_user_id),
):
    fields_set = getattr(body, "model_fields_set", None)
    if fields_set is None:
        fields_set = getattr(body, "__fields_set__", set())

    folder_update = None
    if "folder_id" in fields_set:
        folder_update = body.folder_id if body.folder_id is not None else 0
    try:
        await patch_user_text_doc(user_id, doc_id, title=body.title, folder_id=folder_update)
    except ValueError as e:
        detail = str(e)
        if detail == "DOC_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        if detail == "DOC_TITLE_EMPTY":
            raise HTTPException(status_code=400, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return PatchUserDocResponse(ok=True)


@app.delete("/api/user-docs/{doc_id}", response_model=OkResponse)
async def api_user_docs_delete(
    doc_id: int,
    user_id: int = Depends(current_user_id),
):
    try:
        await delete_user_text_doc(user_id, doc_id)
    except ValueError as e:
        detail = str(e)
        if detail == "DOC_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return OkResponse(ok=True)





@app.post("/api/dev/fts/rebuild", response_model=OkResponse)
async def dev_fts_rebuild(user_id: int = Depends(current_user_id)):
    if not settings.dev_mode:
        raise HTTPException(status_code=404, detail="Not found")
    async with engine.begin() as conn:
        await ensure_notes_fts5_async(conn, rebuild_if_created=False)
        await rebuild_notes_fts5_async(conn)
    return OkResponse(ok=True)


@app.get("/api/observed-patterns/suggestion", response_model=ObservedPatternSuggestion | None)
async def api_observed_patterns_suggestion(user_id: int = Depends(current_user_id)):
    suggestion = await get_observed_suggestion(user_id)
    if not suggestion:
        return Response(status_code=204)
    title = await resolve_target_title(user_id, suggestion.action, suggestion.target_id)
    return ObservedPatternSuggestion(
        id=suggestion.id,
        file_kind=suggestion.file_kind,
        action=suggestion.action,  # type: ignore
        target=ObservedPatternTarget(id=suggestion.target_id, title=title),
        count=suggestion.count,
    )


@app.post("/api/observed-patterns/{pattern_id}/accept", response_model=OkResponse)
async def api_observed_patterns_accept(pattern_id: int, user_id: int = Depends(current_user_id)):
    try:
        await accept_observed_suggestion(user_id, pattern_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    return OkResponse(ok=True)


@app.post("/api/observed-patterns/{pattern_id}/dismiss", response_model=OkResponse)
async def api_observed_patterns_dismiss(pattern_id: int, user_id: int = Depends(current_user_id)):
    await dismiss_observed_suggestion(user_id, pattern_id)
    return OkResponse(ok=True)

@app.post("/api/observed-patterns/{pattern_id}/ignore", response_model=OkResponse)
async def api_observed_patterns_ignore(pattern_id: int, user_id: int = Depends(current_user_id)):
    try:
        await suppress_observed_suggestion(user_id, pattern_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    return OkResponse(ok=True)

@app.get("/api/me/subscription", response_model=SubscriptionOut)
async def api_me_subscription(user_id: int = Depends(current_user_id)):
    return SubscriptionOut(**(await get_subscription_out(user_id)))

@app.get("/api/billing/tribute/links", response_model=CheckoutLinksOut)
async def api_tribute_links(user_id: int = Depends(current_user_id)):
    # digital product links. Tribute docs: t.me/tribute/app?startapp=p<ID> and web.tribute.tg/p/<ID>
    pid = int(settings.tribute_pro_product_id or 0)
    if pid <= 0:
        return CheckoutLinksOut(telegram_url=None, web_url=None)
    return CheckoutLinksOut(
        telegram_url=f"https://t.me/tribute/app?startapp=p{pid}",
        web_url=f"https://web.tribute.tg/p/{pid}",
    )

@app.post("/api/webhooks/tribute", response_model=OkResponse)
async def api_tribute_webhook(request: Request):
    raw = await request.body()
    sig = request.headers.get("trbt-signature")
    if not verify_tribute_signature(raw, sig):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")
    try:
        data = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid webhook data")
    if not isinstance(data, dict):
        raise HTTPException(status_code=400, detail="Invalid webhook data")
    await process_tribute_webhook(data, raw)
    return OkResponse(ok=True)


@app.get("/api/me/domain_rules", response_model=list[DomainRuleOut])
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

@app.post("/api/me/domain_rules", response_model=DomainRuleOut)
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


@app.put("/api/me/domain_rules/{rule_id}", response_model=DomainRuleOut)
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

@app.delete("/api/me/domain_rules/{rule_id}", response_model=OkResponse)
async def api_delete_domain_rule(rule_id: int, user_id: int = Depends(current_user_id)):
    await delete_domain_rule(user_id, rule_id)
    return OkResponse(ok=True)

@app.post("/api/me/file_kind_rules", response_model=FileKindRuleOut)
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

@app.get("/api/domain_rules", response_model=list[DomainRuleOut])
async def api_list_domain_rules_alias(user_id: int = Depends(current_user_id)):
    return await api_list_domain_rules(user_id)

@app.post("/api/domain_rules", response_model=DomainRuleOut)
async def api_create_domain_rule_alias(body: DomainRuleIn, user_id: int = Depends(current_user_id)):
    return await api_create_domain_rule(body, user_id)

@app.patch("/api/domain_rules/{rule_id}", response_model=DomainRuleOut)
async def api_update_domain_rule_alias(rule_id: int, body: DomainRuleIn, user_id: int = Depends(current_user_id)):
    return await api_update_domain_rule(rule_id, body, user_id)

@app.delete("/api/domain_rules/{rule_id}", response_model=OkResponse)
async def api_delete_domain_rule_alias(rule_id: int, user_id: int = Depends(current_user_id)):
    return await api_delete_domain_rule(rule_id, user_id)

@app.get("/api/domains/pinned", response_model=list[PinnedDomainFolder])
async def api_pinned_domains(user_id: int = Depends(current_user_id)):
    rules = await list_domain_rules(user_id)
    pinned = [r for r in rules if bool(r.is_pinned)]
    # count via boxes API by tag_name
    from sqlalchemy import select, func
    from worknotes.db.session import SessionLocal
    from worknotes.db.models import Note, Tag
    out: list[PinnedDomainFolder] = []
    async with SessionLocal() as s:
        for r in pinned[:20]:
            q = select(func.count()).select_from(Note).where(
                Note.user_id==user_id,
                Note.status.in_(("active", "processing")),
                Note.tags.any(Tag.name == r.tag_name),
            )
            cnt = int((await s.execute(q)).scalar_one())
            out.append(PinnedDomainFolder(id=r.id, domain=r.domain, tag_name=r.tag_name, count=cnt))
    out.sort(key=lambda x: x.count, reverse=True)
    return out

@app.get("/api/domains", response_model=list[str])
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

@app.get("/api/me/rules", response_model=UserRules)
async def api_get_rules(user_id: int = Depends(current_user_id)):
    return UserRules(**(await get_user_rules(user_id)))

@app.put("/api/me/rules", response_model=UserRules)
async def api_set_rules(body: UserRules, user_id: int = Depends(current_user_id)):
    merged = await set_user_rules(user_id, body.model_dump())
    return UserRules(**merged)

@app.get("/api/boxes/summary", response_model=BoxesSummary)
async def api_boxes_summary(user_id: int = Depends(current_user_id)):
    return await boxes_summary(user_id)

@app.get("/api/boxes/{box_id}", response_model=NotesPage)
async def api_box_list(box_id: str, limit: int = 20, offset: int = 0, user_id: int = Depends(current_user_id)):
    try:
        return await list_notes_by_box(user_id, box_id, limit=limit, offset=offset)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.get("/api/boxes/tag/{tag_name}", response_model=NotesPage)
async def api_box_by_tag(tag_name: str, limit: int = 20, offset: int = 0, user_id: int = Depends(current_user_id)):
    return await list_notes_by_tag(user_id, tag_name, limit=limit, offset=offset)

@app.get("/api/inbox/count", response_model=InboxCountResponse)
async def api_inbox_count(user_id: int = Depends(current_user_id)):
    return InboxCountResponse(count=await inbox_count(user_id))

@app.get("/api/inbox/next", response_model=InboxNextResponse)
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
        # показываем предложение только в инбоксе (нет тегов) и если правило режима suggest совпало
        if note.text:
            rules = await list_domain_rules(user_id)
            matched = match_note(note, rules)
            if matched:
                rule = matched.rule
                if getattr(rule, "mode", None) == "suggest":
                    suggested_tag = getattr(rule, "tag_name", None)
                    suggested_domain = getattr(rule, "domain", None)
        return InboxNextResponse(note=note_to_out(note, suggested_tag=suggested_tag, suggested_domain=suggested_domain), remaining_count=remaining)
    return InboxNextResponse(note=None, remaining_count=remaining)

@app.post("/api/inbox/auto_sort/preview", response_model=AutoSortPreviewResponse)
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


@app.post("/api/inbox/auto_sort/apply", response_model=AutoSortApplyResponse)
async def api_inbox_auto_sort_apply(
    body: AutoSortApplyBody,
    user_id: int = Depends(current_user_id),
):
    try:
        return await apply_autosort_plan(user_id, body.plan_id, body.note_ids, body.apply_needs_review)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/api/inbox/auto_sort/resolve_apply", response_model=AutoSortResolveApplyResponse)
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


@app.post("/api/inbox/auto_sort/undo", response_model=AutoSortUndoResponse)
async def api_inbox_auto_sort_undo(
    body: AutoSortUndoBody | None = None,
    user_id: int = Depends(current_user_id),
):
    payload = body or AutoSortUndoBody()
    return await undo_autosort_run(user_id, payload.run_id)


@app.post("/api/inbox/auto_sort/ignore", response_model=OkResponse)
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


@app.post("/api/inbox/auto_sort/ignore_bulk", response_model=AutoSortIgnoreBulkResponse)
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


@app.post("/api/inbox/auto_sort", response_model=AutoSortQuickApplyResponse)
async def api_inbox_auto_sort(user_id: int = Depends(current_user_id)):
    return await quick_apply_autosort(user_id)


# --- Manual inbox flow: list + patch tags ---
@app.get("/api/notes", response_model=NotesListResponse)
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

@app.get("/api/notes/{note_id}", response_model=NoteOut)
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


@app.patch("/api/notes/{note_id}", response_model=NoteOut)
async def api_note_patch(note_id: int, body: NotePatchBody, user_id: int = Depends(current_user_id)):
    """Replace note tags (manual sorting).

    This is intentionally a *replace* operation (not add/remove) to make UI simple.
    """
    try:
        note = await replace_note_tags(user_id, note_id, body.tags)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return note_to_out(note)


@app.post("/api/notes/{note_id}/move-to-folder", response_model=NoteOut)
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



@app.post("/api/notes/bulk", response_model=BulkActionResult)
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

@app.post("/api/notes/{note_id}/pin/toggle", response_model=PinToggleResponse)
async def api_pin_toggle(note_id: int, user_id: int = Depends(current_user_id)):
    return PinToggleResponse(is_pinned=await toggle_pin(user_id, note_id))

@app.post("/api/notes/{note_id}/archive", response_model=OkResponse)
async def api_archive(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await archive_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
    return OkResponse(ok=True)

@app.post("/api/notes/{note_id}/unarchive", response_model=OkResponse)
async def api_unarchive(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await unarchive_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
    return OkResponse(ok=True)

@app.delete("/api/notes/{note_id}", response_model=OkResponse)
async def api_delete(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await delete_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
    return OkResponse(ok=True)

@app.post("/api/notes/{note_id}/restore", response_model=OkResponse)
async def api_restore(note_id: int, user_id: int = Depends(current_user_id)):
    try:
        await restore_note(user_id, note_id)
    except ValueError as e:
        if str(e) == "NOTE_NOT_FOUND":
            raise HTTPException(status_code=404, detail="NOTE_NOT_FOUND")
        raise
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
