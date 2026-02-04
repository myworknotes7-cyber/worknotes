from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse

from worknotes.api.deps import current_user_id, get_file_source
from worknotes.schemas import DocMetaOut, DocContentResponse, DocContentUpdateBody, DocContentUpdateResponse
from worknotes.services.docs_service import (
    get_doc as get_doc_record,
    ensure_doc_size,
    get_doc_content as get_doc_content_service,
    update_doc_content as update_doc_content_service,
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
