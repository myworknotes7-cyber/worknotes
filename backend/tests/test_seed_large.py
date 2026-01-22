import pytest

from .helpers.common import dev_auth_headers


@pytest.mark.asyncio
async def test_seed_large_dataset(async_client):
    headers = await dev_auth_headers(async_client)
    resp = await async_client.post("/api/dev/seed?reset=1&dataset=LARGE", headers=headers)
    assert resp.status_code == 200, resp.text

    summary = await async_client.get("/api/boxes/summary", headers=headers)
    assert summary.status_code == 200, summary.text
    data = summary.json()

    assert data["inbox"] >= 50
    assert data["video"] >= 10
    assert data["audio"] >= 10
    assert data["photo"] >= 10
    assert data["doc"] >= 10
    assert data["linkfile"] >= 10
    assert data["archived"] >= 1
    assert data["deleted"] >= 1

    tags = await async_client.get("/api/tags?limit=50", headers=headers)
    assert tags.status_code == 200, tags.text
    assert tags.json().get("total", 0) >= 10

    pinned = await async_client.get("/api/notes?status=active&pinned=true&page=1&page_size=1", headers=headers)
    assert pinned.status_code == 200, pinned.text
    assert pinned.json().get("total", 0) >= 1

    url_count = 0
    page = 1
    seen = 0
    total = None
    while True:
        resp = await async_client.get(
            f"/api/notes?box=inbox&page={page}&page_size=50",
            headers=headers,
        )
        assert resp.status_code == 200, resp.text
        payload = resp.json()
        items = payload.get("items", [])
        if total is None:
            total = payload.get("total", 0)
        if not items:
            break
        url_count += sum(1 for item in items if item.get("url"))
        seen += len(items)
        if total is not None and seen >= total:
            break
        page += 1
    assert url_count >= 150

    preview = await async_client.post("/api/inbox/auto_sort/preview", headers=headers, json={})
    assert preview.status_code == 200, preview.text
    assert preview.json().get("items")
