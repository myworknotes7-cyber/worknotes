from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import base64
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from worknotes.core.settings import settings
from worknotes.db.models import Subscription, BillingEvent
from worknotes.db.session import SessionLocal
from worknotes.services.user_service import get_or_create_user_by_tg


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _safe_eq(a: str, b: str) -> bool:
    try:
        return hmac.compare_digest(a, b)
    except Exception:
        return a == b


def verify_tribute_signature(raw_body: bytes, header_signature: str | None) -> bool:
    if not settings.tribute_api_key:
        # if you didn't configure Tribute, reject to avoid accepting random requests
        return False
    if not header_signature:
        return False

    key = settings.tribute_api_key.encode("utf-8")
    mac = hmac.new(key, raw_body, hashlib.sha256).digest()
    hex_sig = mac.hex()
    b64_sig = base64.b64encode(mac).decode("utf-8")

    hs = header_signature.strip()
    # tolerate common formats: "<hex>", "sha256=<hex>", "<base64>"
    if hs.startswith("sha256="):
        hs = hs.split("=", 1)[1].strip()

    return _safe_eq(hs, hex_sig) or _safe_eq(hs, b64_sig)


def _deep_find_tg_user_id(obj: Any) -> Optional[int]:
    """Best-effort extraction: Tribute docs indicate Telegram ID is present in webhook payload."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            lk = str(k).lower()
            if lk in ("tg_user_id", "telegram_user_id", "telegram_id"):
                try:
                    return int(v)
                except Exception:
                    pass
        # sometimes user is nested
        if "user" in obj:
            uid = _deep_find_tg_user_id(obj["user"])
            if uid:
                return uid
        for v in obj.values():
            uid = _deep_find_tg_user_id(v)
            if uid:
                return uid
    elif isinstance(obj, list):
        for it in obj:
            uid = _deep_find_tg_user_id(it)
            if uid:
                return uid
    return None


def _parse_dt(value: Any) -> Optional[datetime]:
    if not value:
        return None
    if isinstance(value, (int, float)):
        # epoch seconds
        try:
            return datetime.fromtimestamp(float(value), tz=timezone.utc)
        except Exception:
            return None
    if isinstance(value, str):
        s = value.strip()
        # handle "Z"
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(s)
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except Exception:
            return None
    return None


def _extract_period_end(payload: dict) -> Optional[datetime]:
    for k in ("current_period_end", "period_end", "expires_at", "expired_at", "end_at", "valid_until"):
        if k in payload:
            dt = _parse_dt(payload.get(k))
            if dt:
                return dt
    return None


def _extract_external_id(payload: dict) -> Optional[str]:
    for k in ("subscription_id", "order_id", "payment_id", "id"):
        v = payload.get(k)
        if v is None:
            continue
        s = str(v).strip()
        if s:
            return s
    return None


async def get_subscription(user_id: int, provider: str = "tribute") -> Subscription | None:
    async with SessionLocal() as s:
        q = select(Subscription).where(Subscription.user_id == user_id, Subscription.provider == provider)
        return (await s.execute(q)).scalars().first()


async def get_subscription_out(user_id: int) -> dict:
    if settings.pro_bypass:
        return {"provider": "bypass", "plan": "pro", "status": "active", "current_period_end": None}

    sub = await get_subscription(user_id, provider="tribute")
    if not sub:
        return {"provider": "tribute", "plan": "free", "status": "inactive", "current_period_end": None}

    # expire on read if needed
    if sub.current_period_end and sub.current_period_end < _now() and sub.status == "active":
        await set_subscription_status(user_id, status="expired", plan=sub.plan, provider=sub.provider)

    sub = await get_subscription(user_id, provider=sub.provider)
    assert sub is not None
    return {
        "provider": sub.provider,
        "plan": sub.plan,
        "status": sub.status,
        "current_period_end": sub.current_period_end.isoformat() if sub.current_period_end else None,
    }


async def is_pro(user_id: int) -> bool:
    if settings.pro_bypass:
        return True

    sub = await get_subscription(user_id, provider="tribute")
    if not sub:
        return False
    if sub.plan != "pro":
        return False
    if sub.status not in ("active", "canceled"):
        return False
    if sub.current_period_end and sub.current_period_end < _now():
        # expired
        await set_subscription_status(user_id, status="expired", plan=sub.plan, provider=sub.provider)
        return False
    return True


async def set_subscription_status(
    user_id: int,
    status: str,
    plan: str,
    provider: str = "tribute",
    current_period_end: Optional[datetime] = None,
    external_id: Optional[str] = None,
    raw: Optional[dict] = None,
) -> None:
    async with SessionLocal() as s:
        q = select(Subscription).where(Subscription.user_id == user_id, Subscription.provider == provider)
        sub = (await s.execute(q)).scalars().first()
        if not sub:
            sub = Subscription(user_id=user_id, provider=provider)
            s.add(sub)

        sub.status = status
        sub.plan = plan
        if current_period_end is not None:
            sub.current_period_end = current_period_end
        if external_id is not None:
            sub.external_id = external_id
        if raw is not None:
            sub.raw = raw

        await s.commit()


async def process_tribute_webhook(event: dict, raw_body: bytes) -> None:
    """Idempotent processing of Tribute webhook events."""
    event_key = _sha256_hex(raw_body)

    async with SessionLocal() as s:
        be = BillingEvent(provider="tribute", event_key=event_key, payload=event)
        s.add(be)
        try:
            await s.commit()
        except IntegrityError:
            # already processed
            await s.rollback()
            return

    name = str(event.get("name") or "").strip()
    payload = event.get("payload") or {}
    if not isinstance(payload, dict):
        payload = {}

    tg_user_id = _deep_find_tg_user_id(payload)
    if tg_user_id is None:
        # cannot map purchase to user
        return

    user = await get_or_create_user_by_tg(int(tg_user_id), "ru")

    # Determine plan and period
    period_end = _extract_period_end(payload)
    if not period_end:
        period_end = _now() + timedelta(days=int(settings.tribute_pro_days or 31))

    external_id = _extract_external_id(payload)

    if name in ("new_subscription", "new_digital_product", "shop_order"):
        await set_subscription_status(
            user_id=user.id,
            provider="tribute",
            plan="pro",
            status="active",
            current_period_end=period_end,
            external_id=external_id,
            raw={"name": name, "payload": payload},
        )
        return

    if name in ("cancelled_subscription",):
        # keep access until period_end if it exists; mark as canceled
        await set_subscription_status(
            user_id=user.id,
            provider="tribute",
            plan="pro",
            status="canceled",
            current_period_end=period_end,
            external_id=external_id,
            raw={"name": name, "payload": payload},
        )
        return
