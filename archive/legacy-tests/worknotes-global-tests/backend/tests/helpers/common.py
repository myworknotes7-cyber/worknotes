import pytest

async def dev_auth_headers(client, tg_user_id: int = 990100001) -> dict:
    resp = await client.post(f"/api/dev/token?tg_user_id={tg_user_id}")
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

async def dev_seed(client, headers: dict, reset: bool = True):
    qs = "?reset=1" if reset else ""
    resp = await client.post(f"/api/dev/seed{qs}", headers=headers)
    assert resp.status_code == 200, resp.text
    return resp.json()
