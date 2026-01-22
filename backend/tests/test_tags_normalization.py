import pytest

from .helpers.common import dev_auth_headers, dev_seed


@pytest.mark.asyncio
async def test_tags_normalization_case_insensitive(async_client):
    headers = await dev_auth_headers(async_client)
    await dev_seed(async_client, headers, reset=True)

    resp = await async_client.get("/api/notes?box=inbox&page=1&page_size=5", headers=headers)
    assert resp.status_code == 200, resp.text
    items = resp.json().get("items", [])
    assert items
    note_id = items[0]["id"]

    resp = await async_client.post(
        f"/api/notes/{note_id}/tags",
        json={"tag_name": "Work"},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text

    resp = await async_client.post(
        f"/api/notes/{note_id}/tags",
        json={"tag_name": "work"},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text

    note = await async_client.get(f"/api/notes/{note_id}", headers=headers)
    assert note.status_code == 200, note.text
    tags = note.json().get("tags", [])
    assert [t.lower() for t in tags].count("#work") == 1

    tags_resp = await async_client.get("/api/tags?query=work&limit=50", headers=headers)
    assert tags_resp.status_code == 200, tags_resp.text
    names = [item.get("name", "").lower() for item in tags_resp.json().get("items", [])]
    assert names.count("#work") == 1
