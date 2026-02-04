from fastapi import APIRouter, Depends, HTTPException, Request, Query
from fastapi.responses import FileResponse

from worknotes.api.deps import current_user_id, get_file_source
from worknotes.schemas import (
    DocMetaOut, DocContentResponse, DocContentUpdateBody, DocContentUpdateResponse,
    UserDocsResponse, UserDocListItem, CreateUserDocBody, CreateUserDocResponse,
    PatchUserDocBody, PatchUserDocResponse, OkResponse,
)
from worknotes.services.docs_service import (
    get_doc as get_doc_record,
    ensure_doc_size,
    get_doc_content as get_doc_content_service,
    update_doc_content as update_doc_content_service,
)
from worknotes.services.user_text_docs_service import (
    list_user_text_docs,
    create_user_text_doc,
    patch_user_text_doc,
    delete_user_text_doc,
)
from worknotes.services.file_source import FileSourceError
from worknotes.services.pdf_cache import PdfCache, PdfCacheTooLarge

router = APIRouter()


@router.get("/api/docs/{doc_id}", response_model=DocMetaOut)
async def api_doc_meta(doc_id: int, request: Request, user_id: int = Depends(current_user_id)):
    doc = await get_doc_record(user_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="not found")
    try:
        doc = await ensure_doc_size(doc, get_file_source(request))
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


@router.get("/api/docs/{doc_id}/pdf")
async def api_doc_pdf(doc_id: int, request: Request, user_id: int = Depends(current_user_id)):
    doc = await get_doc_record(user_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="not found")
    if doc.mime != "application/pdf":
        raise HTTPException(status_code=400, detail="NOT_PDF")
    if not doc.tg_file_id:
        raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")

    file_source = get_file_source(request)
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


@router.get("/api/docs/{doc_id}/content", response_model=DocContentResponse)
async def api_doc_content(doc_id: int, request: Request, user_id: int = Depends(current_user_id)):
    try:
        payload = await get_doc_content_service(user_id, doc_id, get_file_source(request))
    except FileSourceError:
        raise HTTPException(status_code=404, detail="FILE_NOT_FOUND")
    except ValueError as e:
        if str(e) == "DOC_NOT_FOUND":
            raise HTTPException(status_code=404, detail="not found")
        raise
    return DocContentResponse(**payload)


@router.put("/api/docs/{doc_id}/content", response_model=DocContentUpdateResponse)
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


@router.get("/api/user-docs", response_model=UserDocsResponse)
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


@router.post("/api/user-docs", response_model=CreateUserDocResponse)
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


@router.patch("/api/user-docs/{doc_id}", response_model=PatchUserDocResponse)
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


@router.delete("/api/user-docs/{doc_id}", response_model=OkResponse)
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
