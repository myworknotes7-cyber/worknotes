import pytest

from tests.helpers.common import dev_auth_headers, dev_seed

pytestmark = pytest.mark.asyncio


async def test_archive_and_unarchive(async_client):
    headers = await dev_auth_headers(async_client, tg_user_id=990300001)
    await dev_seed(async_client, headers, reset=True)

    # grab one inbox note
    resp = await async_client.get("/api/notes?status=inbox&page=1&page_size=1", headers=headers)
    assert resp.status_code == 200, resp.text
    note_id = resp.json()["items"][0]["id"]

    # archive
    resp = await async_client.post(f"/api/notes/{note_id}/archive", headers=headers)
    assert resp.status_code == 200, resp.text

    # it should appear in archived
    resp = await async_client.get("/api/notes?status=archived&page=1&page_size=50", headers=headers)
    assert resp.status_code == 200, resp.text
    ids = {n["id"] for n in resp.json()["items"]}
    assert note_id in ids

    # unarchive
    resp = await async_client.post(f"/api/notes/{note_id}/unarchive", headers=headers)
    assert resp.status_code == 200, resp.text

    resp = await async_client.get("/api/notes?status=active&page=1&page_size=50", headers=headers)
    assert resp.status_code == 200, resp.text
    ids = {n["id"] for n in resp.json()["items"]}
    assert note_id in ids


async def test_bulk_archive_and_deleted_list(async_client):
    headers = await dev_auth_headers(async_client, tg_user_id=990300002)
    await dev_seed(async_client, headers, reset=True)

    # bulk archive two inbox notes
    resp = await async_client.get("/api/notes?status=inbox&page=1&page_size=2", headers=headers)
    assert resp.status_code == 200, resp.text
    items = resp.json()["items"]
    assert len(items) >= 2
    ids = [items[0]["id"], items[1]["id"]]

    resp = await async_client.post(
        "/api/notes/bulk",
        headers=headers,
        json={"action": "archive", "note_ids": ids},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["updated"] >= 2

    resp = await async_client.get("/api/notes?status=archived&page=1&page_size=50", headers=headers)
    assert resp.status_code == 200, resp.text
    archived_ids = {n["id"] for n in resp.json()["items"]}
    assert set(ids).issubset(archived_ids)

    # delete one note and ensure it shows in deleted list
    resp = await async_client.get("/api/notes?status=active&page=1&page_size=1", headers=headers)
    assert resp.status_code == 200, resp.text
    del_id = resp.json()["items"][0]["id"]

    resp = await async_client.delete(f"/api/notes/{del_id}", headers=headers)
    assert resp.status_code == 200, resp.text

    resp = await async_client.get("/api/notes?status=deleted&page=1&page_size=50", headers=headers)
    assert resp.status_code == 200, resp.text
    deleted_ids = {n["id"] for n in resp.json()["items"]}
    assert del_id in deleted_ids
