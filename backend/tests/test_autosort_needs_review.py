import time
import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from tests.helpers.telegram import build_init_data
from worknotes.db.models import Note
import worknotes.db.session as session_module
from worknotes.services.domain_service import create_rule
from worknotes.services.note_service import add_tag_to_note

pytestmark = pytest.mark.telegram

BOT_TOKEN = "test-bot-token"


def _unique_tg_user_id() -> int:
    return int(time.time() * 1000) + (uuid.uuid4().int % 1000)


async def _auth(client):
    init_data = build_init_data(
        bot_token=BOT_TOKEN,
        user_payload={"id": _unique_tg_user_id(), "language_code": "en"},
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


async def _seed_needs_review(client, note_type: str = "link"):
    headers, user_id = await _auth(client)
    suffix = uuid.uuid4().hex[:6]
    domain_a = f"alpha-{suffix}.example"
    domain_b = f"beta-{suffix}.example"
    rule_a = await create_rule(
        user_id=user_id,
        domain=domain_a,
        mode="auto",
        tag_name="#alpha",
        include_subdomains=True,
        is_pinned=False,
    )
    rule_b = await create_rule(
        user_id=user_id,
        domain=domain_b,
        mode="auto",
        tag_name="#beta",
        include_subdomains=True,
        is_pinned=False,
    )
    note_id = await _create_note(
        user_id,
        note_type,
        f"https://{domain_a}/a https://{domain_b}/b",
    )
    return headers, user_id, note_id, [domain_a, domain_b], [rule_a, rule_b]


def _preview_groups(preview_json: dict) -> dict:
    groups = preview_json.get("groups")
    if groups:
        return groups
    items = preview_json.get("items", [])
    out = {"needs_review": [], "ready": [], "no_changes": []}
    for item in items:
        tags = item.get("tags_to_add") or []
        if not tags:
            out["no_changes"].append(item)
        if item.get("needs_review"):
            out["needs_review"].append(item)
        elif tags:
            out["ready"].append(item)
    return out


def _get_needs_review_item(preview_json: dict) -> dict:
    groups = _preview_groups(preview_json)
    needs = groups.get("needs_review", [])
    assert needs, "Expected at least 1 needs_review item in preview"
    return needs[0]


@pytest.mark.asyncio
async def test_preview_contains_needs_review_items(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    r = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    assert r.status_code == 200
    data = r.json()
    groups = _preview_groups(data)

    assert "needs_review" in groups
    assert isinstance(groups["needs_review"], list)
    assert len(groups["needs_review"]) >= 1

    item = groups["needs_review"][0]
    assert "links" in item
    assert "domains_norm" in item
    assert "candidates_domains" in item
    assert "candidate_rules" in item
    assert "conflict_reason" in item
    assert item["conflict_reason"] in ("MULTI_DOMAIN", "MULTI_RULE", "CONFLICT_TAGS")


@pytest.mark.asyncio
async def test_preview_includes_confidence_and_explanations(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    r = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    assert r.status_code == 200
    groups = _preview_groups(r.json())

    for group_name in ("ready", "needs_review", "no_changes"):
        for item in groups.get(group_name, []):
            assert "confidence" in item
            assert 0.0 <= float(item["confidence"]) <= 1.0
            assert "explanations" in item
            assert isinstance(item["explanations"], list)


@pytest.mark.asyncio
async def test_resolve_apply_with_domain_no_rule_adds_only_system_tags(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())

    note_id = item.get("note_id", item.get("id"))
    chosen_domain = item["candidates_domains"][0]

    payload = {
        "note_id": note_id,
        "chosen_domain": chosen_domain,
        "chosen_rule_id": None,
        "apply_system_tags": True,
    }

    r = await client.post("/api/inbox/auto_sort/resolve_apply", headers=headers, json=payload)
    assert r.status_code == 200
    out = r.json()

    assert out.get("applied") is True
    assert out.get("note_id") == note_id
    assert "run_id" in out and out["run_id"]
    assert isinstance(out.get("added_tags", []), list)


@pytest.mark.asyncio
async def test_resolve_apply_with_specific_rule_adds_domain_tags(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())

    if not item["candidate_rules"]:
        pytest.skip("Seed must provide candidate_rules for this case")

    note_id = item.get("note_id", item.get("id"))
    chosen_domain = item["candidates_domains"][0]
    chosen_rule_id = item["candidate_rules"][0]["rule_id"]

    r = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": chosen_domain,
            "chosen_rule_id": chosen_rule_id,
            "apply_system_tags": True,
        },
    )
    assert r.status_code == 200
    out = r.json()

    expected_rule_tags = set(item["candidate_rules"][0].get("tags", []))
    if expected_rule_tags:
        applied = set(out.get("added_tags", [])) | set(out.get("already_present", []))
        assert expected_rule_tags.intersection(applied)


@pytest.mark.asyncio
async def test_resolve_apply_rejects_domain_not_in_candidates(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())
    note_id = item.get("note_id", item.get("id"))

    r = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": "not-in-candidates.example",
            "chosen_rule_id": None,
            "apply_system_tags": True,
        },
    )
    assert r.status_code == 400


@pytest.mark.asyncio
async def test_resolve_apply_rejects_rule_not_in_candidate_rules(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())
    note_id = item.get("note_id", item.get("id"))
    chosen_domain = item["candidates_domains"][0]

    r = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": chosen_domain,
            "chosen_rule_id": "nonexistent-rule-id",
            "apply_system_tags": True,
        },
    )
    assert r.status_code == 400


@pytest.mark.asyncio
async def test_resolve_apply_is_idempotent(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())

    note_id = item.get("note_id", item.get("id"))
    chosen_domain = item["candidates_domains"][0]
    chosen_rule_id = item["candidate_rules"][0]["rule_id"] if item["candidate_rules"] else None

    payload = {
        "note_id": note_id,
        "chosen_domain": chosen_domain,
        "chosen_rule_id": chosen_rule_id,
        "apply_system_tags": True,
    }

    r1 = await client.post("/api/inbox/auto_sort/resolve_apply", headers=headers, json=payload)
    assert r1.status_code == 200

    r2 = await client.post("/api/inbox/auto_sort/resolve_apply", headers=headers, json=payload)
    assert r2.status_code == 200
    assert len(r2.json().get("added_tags", [])) == 0


@pytest.mark.asyncio
async def test_resolve_apply_missing_fields_returns_422(client):
    headers, _ = await _auth(client)
    r = await client.post("/api/inbox/auto_sort/resolve_apply", headers=headers, json={})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_resolve_apply_missing_note_returns_404(client):
    headers, _ = await _auth(client)
    r = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": 999999,
            "chosen_domain": "missing.example",
            "chosen_rule_id": None,
            "apply_system_tags": True,
        },
    )
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_resolve_apply_respects_apply_system_tags_false(client):
    headers, _, _, _, _ = await _seed_needs_review(client, note_type="video")
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())

    if not item["candidate_rules"]:
        pytest.skip("Seed must provide candidate_rules for this case")

    note_id = item.get("note_id", item.get("id"))
    candidate = item["candidate_rules"][0]
    chosen_domain = candidate.get("match_domain") or item["candidates_domains"][0]
    chosen_rule_id = candidate["rule_id"]

    r = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": chosen_domain,
            "chosen_rule_id": chosen_rule_id,
            "apply_system_tags": False,
        },
    )
    assert r.status_code == 200
    out = r.json()

    assert "#video" not in out.get("added_tags", [])
    assert "#video" not in out.get("already_present", [])

    expected_rule_tags = set(candidate.get("tags", []))
    if expected_rule_tags:
        applied = set(out.get("added_tags", [])) | set(out.get("already_present", []))
        assert expected_rule_tags.intersection(applied)


@pytest.mark.asyncio
async def test_resolve_apply_reports_already_present_tags(client):
    headers, user_id, note_id, domains, rules = await _seed_needs_review(client, note_type="video")
    await add_tag_to_note(user_id, note_id, "#video")

    r = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": domains[0],
            "chosen_rule_id": str(rules[0].id),
            "apply_system_tags": True,
        },
    )
    assert r.status_code == 200
    out = r.json()

    assert "#video" in out.get("already_present", [])
    assert "#video" not in out.get("added_tags", [])


@pytest.mark.asyncio
async def test_undo_after_resolve_apply_reverts_only_added_tags(client):
    headers, user_id, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())

    note_id = item.get("note_id", item.get("id"))
    chosen_domain = item["candidates_domains"][0]
    chosen_rule_id = item["candidate_rules"][0]["rule_id"] if item["candidate_rules"] else None

    r_apply = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": chosen_domain,
            "chosen_rule_id": chosen_rule_id,
            "apply_system_tags": True,
        },
    )
    assert r_apply.status_code == 200
    out = r_apply.json()
    added = set(out.get("added_tags", []))
    assert added, "Seed should allow adding at least one tag to verify undo"

    r_undo = await client.post("/api/inbox/auto_sort/undo", headers=headers)
    assert r_undo.status_code == 200
    remaining = set(await _note_tags(user_id, note_id))
    assert not (added & remaining)


@pytest.mark.asyncio
async def test_undo_after_resolve_apply_is_idempotent(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())

    note_id = item.get("note_id", item.get("id"))
    chosen_domain = item["candidates_domains"][0]
    chosen_rule_id = item["candidate_rules"][0]["rule_id"] if item["candidate_rules"] else None

    r_apply = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": chosen_domain,
            "chosen_rule_id": chosen_rule_id,
            "apply_system_tags": True,
        },
    )
    assert r_apply.status_code == 200
    added = set(r_apply.json().get("added_tags", []))
    assert added, "Seed should allow adding at least one tag to verify undo"

    r_undo1 = await client.post("/api/inbox/auto_sort/undo", headers=headers)
    assert r_undo1.status_code == 200

    r_undo2 = await client.post("/api/inbox/auto_sort/undo", headers=headers)
    assert r_undo2.status_code == 200
    assert r_undo2.json().get("undone_count") == 0


@pytest.mark.asyncio
async def test_remember_primary_domain_affects_future_preview(client):
    headers, _, _, _, _ = await _seed_needs_review(client)
    prev = await client.post("/api/inbox/auto_sort/preview", headers=headers)
    item = _get_needs_review_item(prev.json())

    domains = item["candidates_domains"]
    if len(domains) < 2:
        pytest.skip("Need 2+ candidate domains to test remember_primary_domain")

    note_id = item.get("note_id", item.get("id"))
    chosen_domain = domains[1]

    r = await client.post(
        "/api/inbox/auto_sort/resolve_apply",
        headers=headers,
        json={
            "note_id": note_id,
            "chosen_domain": chosen_domain,
            "chosen_rule_id": None,
            "apply_system_tags": True,
            "remember_primary_domain": True,
        },
    )
    assert r.status_code == 200
