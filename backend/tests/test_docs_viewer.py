import importlib
import os
from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient


@pytest.fixture()
def docs_app(app, tmp_path):
    from worknotes.core.settings import settings
    settings.file_source = "mock"
    settings.tg_mock_dir = str(Path(__file__).resolve().parents[1] / "data" / "tg_mock")
    settings.pdf_cache_dir = str(tmp_path / "pdf_cache")
    settings.pdf_cache_ttl_seconds = 3600
    settings.pdf_cache_max_total_bytes = 600
    settings.text_max_edit_bytes = 2_000_000

    from worknotes.services.file_source import build_file_source
    app.state.file_source = build_file_source()
    return app


@pytest_asyncio.fixture()
async def client(docs_app):
    transport = ASGITransport(app=docs_app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


def _auth_headers(user_id: int) -> dict:
    from worknotes.core.security import issue_jwt
    return {"Authorization": f"Bearer {issue_jwt(user_id)}"}


async def _seed_docs():
    from worknotes.services.user_service import get_or_create_user_by_tg
    from worknotes.services.docs_service import create_doc

    user = await get_or_create_user_by_tg(999001, "ru")
    doc_pdf = await create_doc(
        user_id=user.id,
        title="Test PDF",
        mime="application/pdf",
        tg_file_id="tg_pdf_1",
        file_name="sample.pdf",
    )
    doc_pdf_2 = await create_doc(
        user_id=user.id,
        title="Test PDF 2",
        mime="application/pdf",
        tg_file_id="tg_pdf_2",
        file_name="sample2.pdf",
    )
    doc_text = await create_doc(
        user_id=user.id,
        title="Test Text",
        mime="text/markdown",
        tg_file_id="tg_txt_1",
        file_name="small.md",
    )
    doc_big = await create_doc(
        user_id=user.id,
        title="Test Big Text",
        mime="text/plain",
        tg_file_id="tg_txt_big",
        file_name="big.txt",
    )
    return user.id, doc_pdf.id, doc_pdf_2.id, doc_text.id, doc_big.id


@pytest.mark.asyncio
async def test_pdf_cache_hit_does_not_call_source_twice(client, docs_app, monkeypatch):
    user_id, doc_pdf_id, _doc_pdf_2_id, _doc_text_id, _doc_big_id = await _seed_docs()
    headers = _auth_headers(user_id)

    calls = {"n": 0}

    def spy_open_stream(*args, **kwargs):
        calls["n"] += 1
        return original_open_stream(*args, **kwargs)

    original_open_stream = docs_app.state.file_source.open_stream
    monkeypatch.setattr(docs_app.state.file_source, "open_stream", spy_open_stream)

    r1 = await client.get(f"/api/docs/{doc_pdf_id}/pdf", headers=headers)
    assert r1.status_code == 200
    assert r1.headers.get("content-type", "").startswith("application/pdf")

    r2 = await client.get(f"/api/docs/{doc_pdf_id}/pdf", headers=headers)
    assert r2.status_code == 200

    assert calls["n"] == 1, f"Expected 1 source call, got {calls['n']}"


@pytest.mark.asyncio
async def test_pdf_cache_eviction_lru(client):
    user_id, doc_pdf_id, doc_pdf_2_id, _doc_text_id, _doc_big_id = await _seed_docs()
    headers = _auth_headers(user_id)

    r1 = await client.get(f"/api/docs/{doc_pdf_id}/pdf", headers=headers)
    assert r1.status_code == 200

    r2 = await client.get(f"/api/docs/{doc_pdf_2_id}/pdf", headers=headers)
    assert r2.status_code == 200

    from worknotes.db.session import SessionLocal
    from worknotes.db.models import PdfCacheEntry
    from sqlalchemy import select, func

    async def _count_cache():
        async with SessionLocal() as session:
            res = await session.execute(select(func.count()).select_from(PdfCacheEntry))
            return int(res.scalar_one())

    cached_count = await _count_cache()
    assert cached_count == 1


@pytest.mark.asyncio
async def test_big_text_is_readonly(client):
    user_id, _doc_pdf_id, _doc_pdf_2_id, _doc_text_id, doc_big_id = await _seed_docs()
    headers = _auth_headers(user_id)

    r = await client.get(f"/api/docs/{doc_big_id}/content", headers=headers)
    assert r.status_code == 200
    data = r.json()
    assert data["mode"] == "readonly"
    assert not data.get("content")


@pytest.mark.asyncio
async def test_put_too_large_returns_413(client):
    user_id, _doc_pdf_id, _doc_pdf_2_id, doc_text_id, _doc_big_id = await _seed_docs()
    headers = _auth_headers(user_id)

    too_big = "a" * 2_500_000
    r = await client.put(
        f"/api/docs/{doc_text_id}/content",
        headers=headers,
        json={"content": too_big},
    )
    assert r.status_code == 413


@pytest.mark.asyncio
async def test_put_accepts_content_version_alias(client):
    user_id, _doc_pdf_id, _doc_pdf_2_id, doc_text_id, _doc_big_id = await _seed_docs()
    headers = _auth_headers(user_id)

    r1 = await client.get(f"/api/docs/{doc_text_id}/content", headers=headers)
    assert r1.status_code == 200
    data = r1.json()
    version = data.get("version")
    assert version is not None

    r2 = await client.put(
        f"/api/docs/{doc_text_id}/content",
        headers=headers,
        json={"content": "updated via alias", "content_version": version},
    )
    assert r2.status_code == 200
    data2 = r2.json()
    assert data2["version"] == version + 1


@pytest.mark.asyncio
async def test_put_rejects_version_alias_mismatch(client):
    user_id, _doc_pdf_id, _doc_pdf_2_id, doc_text_id, _doc_big_id = await _seed_docs()
    headers = _auth_headers(user_id)

    r1 = await client.get(f"/api/docs/{doc_text_id}/content", headers=headers)
    assert r1.status_code == 200
    data = r1.json()
    version = data.get("version")
    assert version is not None

    r2 = await client.put(
        f"/api/docs/{doc_text_id}/content",
        headers=headers,
        json={"content": "bad alias mismatch", "version": version, "content_version": version + 1},
    )
    assert r2.status_code == 409
    assert r2.json().get("detail") == "ALIAS_VERSION_CONFLICT"


@pytest.mark.asyncio
async def test_put_rejects_doc_version_mismatch(client):
    user_id, _doc_pdf_id, _doc_pdf_2_id, doc_text_id, _doc_big_id = await _seed_docs()
    headers = _auth_headers(user_id)

    r1 = await client.get(f"/api/docs/{doc_text_id}/content", headers=headers)
    assert r1.status_code == 200
    data = r1.json()
    version = data.get("version")
    assert version is not None

    r2 = await client.put(
        f"/api/docs/{doc_text_id}/content",
        headers=headers,
        json={"content": "bad doc version", "version": version + 1},
    )
    assert r2.status_code == 409
    assert r2.json().get("detail") == "VERSION_MISMATCH"
