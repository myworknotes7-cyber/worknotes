import pytest

from tests.helpers.telegram import build_init_data

pytestmark = pytest.mark.telegram

BOT_TOKEN = "test-bot-token"


async def _auth_headers(client):
    init_data = build_init_data(
        bot_token=BOT_TOKEN,
        user_payload={"id": 990001, "language_code": "en"},
        auth_date=1700000100,
    )
    resp = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_health_ok(client):
    resp = await client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"ok": True}


@pytest.mark.asyncio
async def test_subscription_shape(client):
    headers = await _auth_headers(client)
    resp = await client.get("/api/me/subscription", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert set(data.keys()) >= {"provider", "plan", "status", "current_period_end"}


@pytest.mark.asyncio
async def test_boxes_summary_shape(client):
    headers = await _auth_headers(client)
    resp = await client.get("/api/boxes/summary", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert set(data.keys()) >= {"inbox", "video", "audio", "photo", "doc", "linkfile", "archived", "deleted"}


@pytest.mark.asyncio
async def test_inbox_count_shape(client):
    headers = await _auth_headers(client)
    resp = await client.get("/api/inbox/count", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "count" in data


@pytest.mark.asyncio
async def test_inbox_next_shape(client):
    headers = await _auth_headers(client)
    resp = await client.get("/api/inbox/next", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert set(data.keys()) >= {"note", "remaining_count"}


@pytest.mark.asyncio
async def test_tags_shape(client):
    headers = await _auth_headers(client)
    resp = await client.get("/api/tags", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert set(data.keys()) >= {"items", "total", "limit", "offset"}
