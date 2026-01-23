import json
from urllib.parse import urlencode

import pytest
from sqlalchemy import func, select

from worknotes.db.models import User
from tests.helpers.telegram import build_init_data, tamper_init_data

pytestmark = pytest.mark.telegram

BOT_TOKEN = "test-bot-token"


@pytest.mark.asyncio
async def test_auth_missing_init_data_returns_400(client):
    resp = await client.post("/api/auth/telegram-webapp", json={})
    assert resp.status_code == 400
    assert resp.json()["detail"] == "init_data required"


@pytest.mark.asyncio
async def test_auth_missing_hash_returns_401(client):
    user_payload = {"id": 123, "language_code": "en"}
    data = {
        "auth_date": "1700000000",
        "user": json.dumps(user_payload, separators=(",", ":"), ensure_ascii=True),
    }
    init_data = urlencode(data)
    resp = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    assert resp.status_code == 401
    assert "init_data missing hash" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_auth_invalid_hash_returns_401(client):
    init_data = build_init_data(
        bot_token=BOT_TOKEN,
        user_payload={"id": 555, "language_code": "en"},
        auth_date=1700000001,
    )
    tampered = tamper_init_data(init_data, "auth_date", "1700009999")
    resp = await client.post("/api/auth/telegram-webapp", json={"init_data": tampered})
    assert resp.status_code == 401
    assert "invalid init_data hash" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_auth_missing_user_returns_400(client):
    data = {"auth_date": "1700000002"}
    data_check_string = "\n".join([f"{k}={v}" for k, v in sorted(data.items())])
    import hashlib
    import hmac

    secret_key = hashlib.sha256(BOT_TOKEN.encode("utf-8")).digest()
    calc_hash = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    data["hash"] = calc_hash
    init_data = urlencode(data)

    resp = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    assert resp.status_code == 400
    assert resp.json()["detail"] == "user missing in init_data"


@pytest.mark.asyncio
async def test_auth_creates_user_and_returns_token(client):
    tg_user_id = 777001
    init_data = build_init_data(
        bot_token=BOT_TOKEN,
        user_payload={"id": tg_user_id, "language_code": "ru"},
        auth_date=1700000003,
    )
    resp = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert data["user"]["locale"] == "ru"

    from worknotes.db.session import SessionLocal
    async with SessionLocal() as s:
        res = await s.execute(select(User).where(User.tg_user_id == tg_user_id))
        u = res.scalar_one()
        assert u.locale == "ru"


@pytest.mark.asyncio
async def test_auth_reuses_existing_user(client):
    tg_user_id = 777002
    init_data = build_init_data(
        bot_token=BOT_TOKEN,
        user_payload={"id": tg_user_id, "language_code": "ru"},
        auth_date=1700000004,
    )
    resp1 = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    resp2 = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    assert resp1.status_code == 200
    assert resp2.status_code == 200
    assert resp1.json()["user"]["id"] == resp2.json()["user"]["id"]

    from worknotes.db.session import SessionLocal
    async with SessionLocal() as s:
        res = await s.execute(select(func.count()).select_from(User).where(User.tg_user_id == tg_user_id))
        assert int(res.scalar_one()) == 1
