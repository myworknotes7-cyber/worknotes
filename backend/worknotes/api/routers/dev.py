from fastapi import APIRouter, Depends, HTTPException, Query

from worknotes.core.settings import settings
from worknotes.dev.seed import seed_user, seed_e2e
from worknotes.schemas import SeedStats, SeedE2EResponse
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
