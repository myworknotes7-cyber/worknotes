import pytest
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from tests.helpers.telegram import build_init_data

pytestmark = pytest.mark.telegram
from worknotes.db.models import Note
import worknotes.db.session as session_module

BOT_TOKEN = "test-bot-token"


async def _auth(client):
    init_data = build_init_data(
        bot_token=BOT_TOKEN,
        user_payload={"id": 990002, "language_code": "en"},
        auth_date=1700000101,
    )
    resp = await client.post("/api/auth/telegram-webapp", json={"init_data": init_data})
    assert resp.status_code == 200
    data = resp.json()
    token = data["access_token"]
    return {"Authorization": f"Bearer {token}"}, int(data["user"]["id"])


async def _create_note(user_id: int, note_type: str, text: str) -> int:
    async with session_module.SessionLocal() as s:
        note = Note(user_id=user_id, type=note_type, text=text, status="active")
        s.add(note)
        await s.commit()
        await s.refresh(note)
        return int(note.id)


async def _note_tags(user_id: int, note_id: int) -> list[str]:
    async with session_module.SessionLocal() as s:
        res = await s.execute(
            select(Note)
            .where(Note.user_id == user_id, Note.id == note_id)
            .options(selectinload(Note.tags))
        )
        note = res.scalar_one()
        return [t.name for t in (note.tags or [])]


@pytest.mark.asyncio
async def test_autosort_preview_returns_plan(client):
    headers, _ = await _auth(client)
    resp = await client.post("/api/dev/seed?reset=1", headers=headers)
    assert resp.status_code == 200

    resp = await client.post("/api/inbox/auto_sort/preview", headers=headers, json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["plan_id"]
    assert isinstance(data["items"], list)
    assert data["summary"]["ready"] >= 0
    assert data["items"], "expected at least one preview item from seed data"
    item = data["items"][0]
    assert "links" in item
    assert "domains_raw" in item
    assert "domains_norm" in item
    assert "candidates_domains" in item
    assert "candidate_rules" in item
    assert "selected_rule_id" in item
    assert "system_tags_to_add" in item
    assert "domain_tags_to_add" in item
    assert "confidence" in item
    assert "conflict_reason" in item
    assert "explanations" in item
    assert isinstance(item["domains_raw"], list)
    assert isinstance(item["domains_norm"], list)
    assert isinstance(item["candidate_rules"], list)
    assert isinstance(item["explanations"], list)


@pytest.mark.asyncio
async def test_autosort_apply_skips_needs_review_by_default(client):
    headers, user_id = await _auth(client)
    resp = await client.post("/api/dev/seed?reset=1", headers=headers)
    assert resp.status_code == 200

    note_id = await _create_note(
        user_id,
        "link",
        "https://youtube.com/watch?v=conflict https://docs.google.com/document/d/conflict",
    )

    preview = await client.post(
        "/api/inbox/auto_sort/preview",
        headers=headers,
        json={"include_tagged": True},
    )
    assert preview.status_code == 200
    items = preview.json()["items"]
    item = next(i for i in items if i["note_id"] == note_id)
    assert item["needs_review"] is True

    apply_resp = await client.post(
        "/api/inbox/auto_sort/apply",
        headers=headers,
        json={"plan_id": preview.json()["plan_id"], "note_ids": [note_id]},
    )
    assert apply_resp.status_code == 200
    data = apply_resp.json()
    assert data["applied_count"] == 0
    assert data["skipped_count"] == 1
    assert await _note_tags(user_id, note_id) == []


@pytest.mark.asyncio
async def test_autosort_undo_restores_tags(client):
    headers, user_id = await _auth(client)
    resp = await client.post("/api/dev/seed?reset=1", headers=headers)
    assert resp.status_code == 200

    note_id = await _create_note(user_id, "link", "https://youtube.com/watch?v=undo1")

    preview = await client.post(
        "/api/inbox/auto_sort/preview",
        headers=headers,
        json={"include_tagged": True},
    )
    assert preview.status_code == 200
    plan_id = preview.json()["plan_id"]

    apply_resp = await client.post(
        "/api/inbox/auto_sort/apply",
        headers=headers,
        json={"plan_id": plan_id, "note_ids": [note_id]},
    )
    assert apply_resp.status_code == 200
    run_id = apply_resp.json()["run_id"]
    assert "#video" in await _note_tags(user_id, note_id)

    undo_resp = await client.post(
        "/api/inbox/auto_sort/undo",
        headers=headers,
        json={"run_id": run_id},
    )
    assert undo_resp.status_code == 200
    assert "#video" not in await _note_tags(user_id, note_id)


@pytest.mark.asyncio
async def test_autosort_ignore_excludes_from_preview(client):
    headers, user_id = await _auth(client)
    resp = await client.post("/api/dev/seed?reset=1", headers=headers)
    assert resp.status_code == 200

    note_id = await _create_note(user_id, "text", "https://example.com/ignore-me")

    preview = await client.post("/api/inbox/auto_sort/preview", headers=headers, json={})
    assert preview.status_code == 200
    items = preview.json()["items"]
    assert any(item["note_id"] == note_id for item in items)

    ignore_resp = await client.post(
        "/api/inbox/auto_sort/ignore",
        headers=headers,
        json={"note_id": note_id, "ignored": True},
    )
    assert ignore_resp.status_code == 200
    assert "#autosort_ignored" in await _note_tags(user_id, note_id)

    preview_hidden = await client.post("/api/inbox/auto_sort/preview", headers=headers, json={})
    assert preview_hidden.status_code == 200
    items_hidden = preview_hidden.json()["items"]
    assert not any(item["note_id"] == note_id for item in items_hidden)

    preview_shown = await client.post(
        "/api/inbox/auto_sort/preview?include_ignored=true",
        headers=headers,
        json={},
    )
    assert preview_shown.status_code == 200
    items_shown = preview_shown.json()["items"]
    item = next(item for item in items_shown if item["note_id"] == note_id)
    assert item["ignored"] is True

    unignore_resp = await client.post(
        "/api/inbox/auto_sort/ignore",
        headers=headers,
        json={"note_id": note_id, "ignored": False},
    )
    assert unignore_resp.status_code == 200
    assert "#autosort_ignored" not in await _note_tags(user_id, note_id)
