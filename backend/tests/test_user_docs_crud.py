import pytest
from httpx import AsyncClient

from worknotes.db.session import SessionLocal
from worknotes.db.models import Doc
from worknotes.core.security import issue_jwt
from worknotes.services.user_service import get_or_create_user_by_tg
from sqlalchemy import select


async def _auth_headers(tg_user_id: int) -> dict:
    user = await get_or_create_user_by_tg(tg_user_id, "ru")
    return user, {"Authorization": f"Bearer {issue_jwt(user.id)}"}


@pytest.mark.asyncio
async def test_user_docs_crud_flow(client: AsyncClient):
    user, headers = await _auth_headers(910001)

    # 1) Create folder
    resp = await client.post("/api/user-folders", headers=headers, json={"name": "Work"})
    assert resp.status_code == 200
    folder = resp.json()
    folder_id = folder["id"]

    resp = await client.get("/api/user-folders", headers=headers)
    assert resp.status_code == 200
    folders = resp.json()["items"]
    assert any(f["id"] == folder_id for f in folders)

    # 2) Create user doc in folder
    resp = await client.post(
        "/api/user-docs",
        headers=headers,
        json={"title": "My Note", "format": "md", "folder_id": folder_id},
    )
    assert resp.status_code == 200
    doc_id = resp.json()["id"]

    resp = await client.get(f"/api/user-docs?folder_id={folder_id}", headers=headers)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any(item["id"] == doc_id and item["mime"] == "text/markdown" for item in items)

    async with SessionLocal() as session:
        res = await session.execute(select(Doc).where(Doc.id == doc_id))
        doc = res.scalar_one()
        assert doc.user_id == user.id
        assert doc.tg_file_id is None
        assert doc.kind == "text"
        assert doc.mime == "text/markdown"

    # 3) Move doc to no folder
    resp = await client.patch(
        f"/api/user-docs/{doc_id}",
        headers=headers,
        json={"folder_id": None},
    )
    assert resp.status_code == 200

    resp = await client.get("/api/user-docs?folder_id=0", headers=headers)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any(item["id"] == doc_id and item["folder_id"] is None for item in items)

    # 4) Delete folder unassigns docs
    resp = await client.post("/api/user-folders", headers=headers, json={"name": "Tmp"})
    assert resp.status_code == 200
    tmp_folder_id = resp.json()["id"]

    resp = await client.patch(
        f"/api/user-docs/{doc_id}",
        headers=headers,
        json={"folder_id": tmp_folder_id},
    )
    assert resp.status_code == 200

    resp = await client.delete(f"/api/user-folders/{tmp_folder_id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["unassigned_docs"] >= 1

    resp = await client.get("/api/user-docs?folder_id=0", headers=headers)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any(item["id"] == doc_id and item["folder_id"] is None for item in items)


@pytest.mark.asyncio
async def test_user_docs_negative_cases(client: AsyncClient):
    user_a, headers_a = await _auth_headers(910010)
    user_b, headers_b = await _auth_headers(910011)

    # duplicate folder name
    resp = await client.post("/api/user-folders", headers=headers_a, json={"name": "Work"})
    assert resp.status_code == 200
    resp = await client.post("/api/user-folders", headers=headers_a, json={"name": "Work"})
    assert resp.status_code == 409

    # create folder for user A
    resp = await client.post("/api/user-folders", headers=headers_a, json={"name": "Private"})
    assert resp.status_code == 200
    folder_id = resp.json()["id"]

    # user B cannot create doc in user A folder
    resp = await client.post(
        "/api/user-docs",
        headers=headers_b,
        json={"title": "Note", "format": "md", "folder_id": folder_id},
    )
    assert resp.status_code == 404

    # user A creates doc
    resp = await client.post(
        "/api/user-docs",
        headers=headers_a,
        json={"title": "Secret", "format": "md", "folder_id": folder_id},
    )
    assert resp.status_code == 200
    doc_id = resp.json()["id"]

    # user B cannot patch/delete user A doc
    resp = await client.patch(
        f"/api/user-docs/{doc_id}",
        headers=headers_b,
        json={"title": "Hacked"},
    )
    assert resp.status_code == 404

    resp = await client.delete(f"/api/user-docs/{doc_id}", headers=headers_b)
    assert resp.status_code == 404

    # user B cannot delete user A folder
    resp = await client.delete(f"/api/user-folders/{folder_id}", headers=headers_b)
    assert resp.status_code == 404

    # sanity: user A can delete
    resp = await client.delete(f"/api/user-docs/{doc_id}", headers=headers_a)
    assert resp.status_code == 200
