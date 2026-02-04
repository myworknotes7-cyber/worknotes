from fastapi import APIRouter, HTTPException, Query, Depends

from worknotes.core.settings import settings
from worknotes.core.security import verify_telegram_webapp_init_data, issue_jwt
from worknotes.schemas import AuthResponse
from worknotes.services.user_service import get_or_create_user_by_tg
from worknotes.api.deps import current_user_id

router = APIRouter()


@router.post("/api/auth/telegram-webapp", response_model=AuthResponse)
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


@router.post("/api/dev/token", response_model=AuthResponse)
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
