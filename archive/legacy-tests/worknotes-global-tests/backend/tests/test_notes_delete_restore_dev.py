import pytest

from tests.helpers.common import dev_auth_headers, dev_seed

@pytest.mark.asyncio
async def test_notes_delete_and_restore_flow(async_client):
    headers = await dev_auth_headers(async_client, tg_user_id=990200001)
    await dev_seed(async_client, headers, reset=True)

    # take one note
    resp = await async_client.get("/api/notes?status=all&page_size=1", headers=headers)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["total"] >= 1
    note_id = body["items"][0]["id"]

    # delete (soft delete)
    resp = await async_client.delete(f"/api/notes/{note_id}", headers=headers)
    assert resp.status_code == 200, resp.text
    assert resp.json().get("ok") is True

    # it should appear in deleted
    resp = await async_client.get("/api/notes?status=deleted&page_size=50", headers=headers)
    assert resp.status_code == 200, resp.text
    ids = {n["id"] for n in resp.json()["items"]}
    assert note_id in ids

    # restore
    resp = await async_client.post(f"/api/notes/{note_id}/restore", headers=headers)
    assert resp.status_code == 200, resp.text
    assert resp.json().get("ok") is True

    resp = await async_client.get("/api/notes?status=active&page_size=50", headers=headers)
    assert resp.status_code == 200, resp.text
    ids = {n["id"] for n in resp.json()["items"]}
    assert note_id in ids
