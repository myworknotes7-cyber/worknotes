import pytest

from tests.helpers.common import dev_auth_headers, dev_seed

pytestmark = pytest.mark.asyncio


async def test_notes_list_filters_and_search(async_client):
    headers = await dev_auth_headers(async_client, tg_user_id=990100222)
    await dev_seed(async_client, headers, reset=True)

    # 1) inbox should contain untagged active notes (seed: 12 manual + 11 autosort)
    r = await async_client.get("/api/notes?box=inbox&page=1&page_size=50", headers=headers)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["total"] == 23

    # 2) system box mapping
    r = await async_client.get("/api/notes?box=video&page=1&page_size=50", headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["total"] == 6

    # 3) domain filter inside inbox (youtube links are untagged)
    r = await async_client.get("/api/notes?status=inbox&domains=youtube.com&page=1&page_size=50", headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["total"] == 5

    # 4) q search (FTS5 preferred, fallback allowed)
    r = await async_client.get("/api/notes?status=inbox&q=auto001&page=1&page_size=50", headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["total"] == 1

    # 5) pinned filter
    r = await async_client.get("/api/notes?status=inbox&page=1&page_size=1", headers=headers)
    note_id = r.json()["items"][0]["id"]
    pin = await async_client.post(f"/api/notes/{note_id}/pin/toggle", headers=headers)
    assert pin.status_code == 200, pin.text

    r = await async_client.get("/api/notes?status=all&pinned=true&page=1&page_size=50", headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["total"] >= 1
