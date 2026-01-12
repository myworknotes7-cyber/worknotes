import pytest

from tests.helpers.common import dev_auth_headers, dev_seed

@pytest.mark.asyncio
@pytest.mark.xfail(reason="Known contract drift: backend returns {ok:true} but frontend expects {deleted:int}. Fix backend to include deleted count.")
async def test_delete_all_returns_deleted_count(async_client):
    headers = await dev_auth_headers(async_client, tg_user_id=990200003)
    await dev_seed(async_client, headers, reset=True)

    before = await async_client.get("/api/notes?status=all&page_size=1", headers=headers)
    assert before.status_code == 200, before.text
    total_before = int(before.json()["total"])

    resp = await async_client.post("/api/me/delete_all", headers=headers)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body.get("ok") is True
    assert body.get("deleted") == total_before

    after = await async_client.get("/api/notes?status=all&page_size=1", headers=headers)
    assert after.status_code == 200, after.text
    assert int(after.json()["total"]) == 0
