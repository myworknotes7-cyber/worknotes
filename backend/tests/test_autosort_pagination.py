import pytest

from tests.helpers.telegram import build_init_data

BOT_TOKEN = "test-bot-token"


async def _auth(client):
    init_data = build_init_data(
        bot_token=BOT_TOKEN,
        user_payload={"id": 990002, "language_code": "en"},
        auth_date=1700000101,
    )
    resp = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    assert resp.status_code == 200
    data = resp.json()
    token = data["access_token"]
    return {"Authorization": f"Bearer {token}"}, int(data["user"]["id"])


@pytest.mark.asyncio
async def test_autosort_preview_offset_paginates(client):
    headers, _ = await _auth(client)
    resp = await client.post("/api/dev/seed?reset=1", headers=headers)
    assert resp.status_code == 200

    first = await client.post(
        "/api/inbox/auto_sort/preview",
        headers=headers,
        json={"limit": 10, "offset": 0},
    )
    assert first.status_code == 200
    first_items = first.json()["items"]
    assert len(first_items) == 10
    first_ids = [item["note_id"] for item in first_items]

    second = await client.post(
        "/api/inbox/auto_sort/preview",
        headers=headers,
        json={"limit": 10, "offset": 10},
    )
    assert second.status_code == 200
    second_items = second.json()["items"]
    assert second_items
    second_ids = [item["note_id"] for item in second_items]
    assert not set(first_ids).intersection(second_ids)
