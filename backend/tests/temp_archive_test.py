import pytest

@pytest.mark.asyncio
@pytest.mark.skip(reason="temp test scaffold: missing fixtures/helpers")
async def test_archive_action_end_to_end(app):
    user = await get_or_create_user_by_tg(1008, "ru")
    
    # 1. Record 'archive' pattern
    for _ in range(THRESHOLD):
        await record_observed_pattern(
            user.id,
            file_kind=".log",
            action="archive",
            target_id="archive", 
        )

    # 2. Get suggestion
    suggestion = await get_suggestion(user.id)
    assert suggestion is not None
    assert suggestion.action == "archive"

    # 3. Accept suggestion
    await accept_suggestion(user.id, suggestion.id)

    # 4. Verify rule created
    rule = await find_rule(user.id, ".log")
    assert rule is not None
    assert rule.action == "archive"

    # 5. Verify rule application (need to mock Note or creating one)
    # Ideally we'd test create_note logic here too, but that requires more setup.
    # For now ensuring the rule exists and services validate 'archive' is key.

