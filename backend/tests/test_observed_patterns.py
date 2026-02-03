import pytest
from sqlalchemy import select

from worknotes.db.models import ObservedPattern, Folder
from worknotes.db.session import SessionLocal
from worknotes.services.file_kind_rule_service import find_rule
from worknotes.services.note_folder_service import create_folder
from worknotes.services.observed_patterns_service import (
    THRESHOLD,
    accept_suggestion,
    dismiss_suggestion,
    suppress_suggestion,
    get_suggestion,
    record_observed_pattern,
)
from worknotes.services.user_service import get_or_create_user_by_tg


@pytest.mark.asyncio
async def test_increment_counter(app):
    user = await get_or_create_user_by_tg(1001, "ru")
    for _ in range(3):
        await record_observed_pattern(
            user.id,
            file_kind=".pdf",
            action="move_to_domain",
            target_id="backend.local",
        )

    async with SessionLocal() as s:
        res = await s.execute(
            select(ObservedPattern).where(
                ObservedPattern.user_id == user.id,
                ObservedPattern.file_kind == ".pdf",
                ObservedPattern.action == "move_to_domain",
                ObservedPattern.target_id == "backend.local",
            )
        )
        row = res.scalar_one()
        assert row.count == 3


@pytest.mark.asyncio
async def test_threshold_creates_suggestion(app):
    user = await get_or_create_user_by_tg(1002, "ru")
    for _ in range(THRESHOLD):
        await record_observed_pattern(
            user.id,
            file_kind=".pdf",
            action="move_to_domain",
            target_id="backend.local",
        )
    suggestion = await get_suggestion(user.id)
    assert suggestion is not None
    assert suggestion.count == THRESHOLD
    assert suggestion.suggested_at is not None


@pytest.mark.asyncio
async def test_accept_creates_rule_and_deletes_pattern(app):
    user = await get_or_create_user_by_tg(1003, "ru")
    for _ in range(THRESHOLD):
        await record_observed_pattern(
            user.id,
            file_kind=".pdf",
            action="move_to_domain",
            target_id="backend.local",
        )
    suggestion = await get_suggestion(user.id)
    assert suggestion is not None

    await accept_suggestion(user.id, suggestion.id)

    async with SessionLocal() as s:
        res = await s.execute(select(ObservedPattern).where(ObservedPattern.id == suggestion.id))
        assert res.scalar_one_or_none() is None

    rule = await find_rule(user.id, ".pdf")
    assert rule is not None
    assert rule.action == "move_to_domain"
    assert rule.target_id == "backend.local"


@pytest.mark.asyncio
async def test_dismiss_clears_suggestion_but_keeps_pattern(app):
    user = await get_or_create_user_by_tg(1004, "ru")
    for _ in range(THRESHOLD):
        await record_observed_pattern(
            user.id,
            file_kind=".pdf",
            action="move_to_domain",
            target_id="backend.local",
        )
    suggestion = await get_suggestion(user.id)
    assert suggestion is not None

    await dismiss_suggestion(user.id, suggestion.id)

    async with SessionLocal() as s:
        res = await s.execute(select(ObservedPattern).where(ObservedPattern.id == suggestion.id))
        row = res.scalar_one_or_none()
        assert row is not None
        assert row.suggested_at is None


@pytest.mark.asyncio
async def test_suppress_mutes_future_suggestions(app):
    user = await get_or_create_user_by_tg(1006, "ru")
    for _ in range(THRESHOLD):
        await record_observed_pattern(
            user.id,
            file_kind=".pdf",
            action="move_to_domain",
            target_id="backend.local",
        )
    suggestion = await get_suggestion(user.id)
    assert suggestion is not None

    await suppress_suggestion(user.id, suggestion.id)

    async with SessionLocal() as s:
        res = await s.execute(select(ObservedPattern).where(ObservedPattern.id == suggestion.id))
        assert res.scalar_one_or_none() is None

    for _ in range(THRESHOLD + 1):
        await record_observed_pattern(
            user.id,
            file_kind=".pdf",
            action="move_to_domain",
            target_id="backend.local",
        )
    assert await get_suggestion(user.id) is None


@pytest.mark.asyncio
async def test_different_file_kind_not_mixed(app):
    user = await get_or_create_user_by_tg(1005, "ru")
    await record_observed_pattern(
        user.id,
        file_kind=".pdf",
        action="move_to_domain",
        target_id="backend.local",
    )
    await record_observed_pattern(
        user.id,
        file_kind="image/*",
        action="move_to_domain",
        target_id="backend.local",
    )

    async with SessionLocal() as s:
        res = await s.execute(select(ObservedPattern).where(ObservedPattern.user_id == user.id))
        rows = res.scalars().all()
        counts = {(r.file_kind, r.action, r.target_id): r.count for r in rows}

    assert counts[(".pdf", "move_to_domain", "backend.local")] == 1
    assert counts[("image/*", "move_to_domain", "backend.local")] == 1


@pytest.mark.asyncio
async def test_accept_move_to_folder_updates_matcher(app):
    user = await get_or_create_user_by_tg(1007, "ru")
    folder = await create_folder(user.id, "Docs", "domain", "example.com")

    for _ in range(THRESHOLD):
        await record_observed_pattern(
            user.id,
            file_kind=".pdf",
            action="move_to_folder",
            target_id=str(folder.id),
        )

    suggestion = await get_suggestion(user.id)
    assert suggestion is not None

    await accept_suggestion(user.id, suggestion.id)

    async with SessionLocal() as s:
        res = await s.execute(select(Folder).where(Folder.id == folder.id))
        updated = res.scalar_one()
        assert updated.matcher_type == "file_ext"
        assert updated.matcher_value == ".pdf"
