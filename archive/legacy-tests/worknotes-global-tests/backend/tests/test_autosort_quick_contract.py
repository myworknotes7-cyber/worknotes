import pytest

from tests.helpers.common import dev_auth_headers, dev_seed

@pytest.mark.asyncio
async def test_quick_autosort_response_shape(async_client):
    headers = await dev_auth_headers(async_client, tg_user_id=990200002)
    await dev_seed(async_client, headers, reset=True)

    resp = await async_client.post("/api/inbox/auto_sort", headers=headers)
    assert resp.status_code == 200, resp.text
    body = resp.json()

    # backend contract: applied_count + skipped_count + stats
    assert "applied_count" in body
    assert "skipped_count" in body
    assert "total" in body
    # run_id may be missing if nothing applied, but usually present
    assert "run_id" in body
