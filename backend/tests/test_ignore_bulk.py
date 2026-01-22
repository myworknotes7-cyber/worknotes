import pytest

from .helpers.common import dev_auth_headers, dev_seed


@pytest.mark.asyncio
async def test_ignore_bulk_adds_and_removes_tag(async_client):
    headers = await dev_auth_headers(async_client)
    await dev_seed(async_client, headers, reset=True)

    resp = await async_client.get("/api/notes?page=1&page_size=5", headers=headers)
    assert resp.status_code == 200, resp.text
    items = resp.json().get("items", [])
    ids = [item["id"] for item in items][:3]
    assert len(ids) >= 3

    resp = await async_client.post(
        "/api/inbox/auto_sort/ignore_bulk",
        json={"note_ids": ids, "ignored": True},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json().get("updated_count") == len(ids)

    for note_id in ids:
        note = await async_client.get(f"/api/notes/{note_id}", headers=headers)
        assert note.status_code == 200, note.text
        assert "#autosort_ignored" in note.json().get("tags", [])

    resp = await async_client.post(
        "/api/inbox/auto_sort/ignore_bulk",
        json={"note_ids": ids, "ignored": False},
        headers=headers,
    )
    assert resp.status_code == 200, resp.text
    assert resp.json().get("updated_count") == len(ids)

    for note_id in ids:
        note = await async_client.get(f"/api/notes/{note_id}", headers=headers)
        assert note.status_code == 200, note.text
        assert "#autosort_ignored" not in note.json().get("tags", [])
