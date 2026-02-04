from fastapi import APIRouter, Depends, HTTPException, Request

from worknotes.api.deps import current_user_id
from worknotes.core.settings import settings
from worknotes.schemas import SubscriptionOut, CheckoutLinksOut, OkResponse
from worknotes.services.billing_service import (
    get_subscription_out,
    verify_tribute_signature,
    process_tribute_webhook,
)

router = APIRouter()


@router.get("/api/me/subscription", response_model=SubscriptionOut)
async def api_me_subscription(user_id: int = Depends(current_user_id)):
    return SubscriptionOut(**(await get_subscription_out(user_id)))


@router.get("/api/billing/tribute/links", response_model=CheckoutLinksOut)
async def api_tribute_links(user_id: int = Depends(current_user_id)):
    # digital product links. Tribute docs: t.me/tribute/app?startapp=p<ID> and web.tribute.tg/p/<ID>
    pid = int(settings.tribute_pro_product_id or 0)
    if pid <= 0:
        return CheckoutLinksOut(telegram_url=None, web_url=None)
    return CheckoutLinksOut(
        telegram_url=f"https://t.me/tribute/app?startapp=p{pid}",
        web_url=f"https://web.tribute.tg/p/{pid}",
    )


@router.post("/api/webhooks/tribute", response_model=OkResponse)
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
