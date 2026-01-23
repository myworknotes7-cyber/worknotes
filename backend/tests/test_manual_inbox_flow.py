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
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_manual_tagging_moves_note_out_of_inbox(client):
    headers = await _auth_headers(client)

    # Deterministic dataset
    resp = await client.post("/api/dev/seed?reset=1", headers=headers)
    assert resp.status_code == 200

    # Auto-sort should consume autosort items + domain-rule links, leaving 18 manual inbox items
    resp = await client.post("/api/inbox/auto_sort", headers=headers)
    assert resp.status_code == 200

    # List manual inbox via the new page-based endpoint
    resp = await client.get("/api/notes?box=inbox&page=1&page_size=50", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 18
    assert len(data["items"]) == 18

    note_id = data["items"][0]["id"]

    # Snapshot counters
    before = (await client.get("/api/boxes/summary", headers=headers)).json()

    # Manual tagging (replace tags)
    resp = await client.patch(f"/api/notes/{note_id}", headers=headers, json={"tags": ["#doc"]})
    assert resp.status_code == 200
    patched = resp.json()
    assert "#doc" in patched.get("tags", [])

    # Inbox should shrink by 1; doc should grow by 1
    after = (await client.get("/api/boxes/summary", headers=headers)).json()
    assert after["inbox"] == before["inbox"] - 1
    assert after["doc"] == before["doc"] + 1

    # Confirm the note is no longer in inbox listing
    resp = await client.get("/api/notes?box=inbox&page=1&page_size=50", headers=headers)
    assert resp.status_code == 200
    data2 = resp.json()
    assert data2["total"] == 17
    assert all(item["id"] != note_id for item in data2["items"])
