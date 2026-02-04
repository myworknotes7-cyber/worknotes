from fastapi import APIRouter, Depends, HTTPException, Query

from worknotes.core.settings import settings
from worknotes.db.fts5 import ensure_notes_fts5_async, rebuild_notes_fts5_async
from worknotes.db.session import engine
from worknotes.dev.seed import seed_user, seed_e2e
from worknotes.schemas import SeedStats, SeedE2EResponse, OkResponse
from worknotes.api.deps import current_user_id

router = APIRouter()


@router.post("/api/dev/seed", response_model=SeedStats)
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


@router.post("/api/dev/seed_e2e", response_model=SeedE2EResponse)
async def dev_seed_e2e(
    user_id: int = Depends(current_user_id),
):
    if not settings.dev_mode:
        raise HTTPException(status_code=404, detail="Not found")
    return await seed_e2e(user_id, reset=True)


@router.post("/api/dev/fts/rebuild", response_model=OkResponse)
async def dev_fts_rebuild(user_id: int = Depends(current_user_id)):
    if not settings.dev_mode:
        raise HTTPException(status_code=404, detail="Not found")
    async with engine.begin() as conn:
        await ensure_notes_fts5_async(conn, rebuild_if_created=False)
        await rebuild_notes_fts5_async(conn)
    return OkResponse(ok=True)
