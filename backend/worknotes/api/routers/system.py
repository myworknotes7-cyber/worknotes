from fastapi import APIRouter, Depends

from worknotes.api.deps import current_user_id
from worknotes.schemas import DeleteAllResponse
from worknotes.services.note_service import purge_deleted, delete_all_user_data

router = APIRouter()


@router.get("/api/health")
async def health():
    return {"ok": True}


@router.post("/api/me/purge_deleted", response_model=dict)
async def api_purge_deleted(user_id: int = Depends(current_user_id)):
    cnt = await purge_deleted(user_id)
    return {"ok": True, "purged": cnt}


@router.post("/api/me/delete_all", response_model=DeleteAllResponse)
async def api_delete_all(user_id: int = Depends(current_user_id)):
    deleted = await delete_all_user_data(user_id)
    return DeleteAllResponse(ok=True, deleted=deleted)
