from fastapi import APIRouter, Depends, HTTPException, Response

from worknotes.api.deps import current_user_id
from worknotes.schemas import ObservedPatternTarget, ObservedPatternSuggestion, OkResponse
from worknotes.services.observed_patterns_service import (
    get_suggestion as get_observed_suggestion,
    accept_suggestion as accept_observed_suggestion,
    dismiss_suggestion as dismiss_observed_suggestion,
    suppress_suggestion as suppress_observed_suggestion,
    resolve_target_title,
)

router = APIRouter()


@router.get("/api/observed-patterns/suggestion", response_model=ObservedPatternSuggestion | None)
async def api_observed_patterns_suggestion(user_id: int = Depends(current_user_id)):
    suggestion = await get_observed_suggestion(user_id)
    if not suggestion:
        return Response(status_code=204)
    title = await resolve_target_title(user_id, suggestion.action, suggestion.target_id)
    return ObservedPatternSuggestion(
        id=suggestion.id,
        file_kind=suggestion.file_kind,
        action=suggestion.action,  # type: ignore
        target=ObservedPatternTarget(id=suggestion.target_id, title=title),
        count=suggestion.count,
    )


@router.post("/api/observed-patterns/{pattern_id}/accept", response_model=OkResponse)
async def api_observed_patterns_accept(pattern_id: int, user_id: int = Depends(current_user_id)):
    try:
        await accept_observed_suggestion(user_id, pattern_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    return OkResponse(ok=True)


@router.post("/api/observed-patterns/{pattern_id}/dismiss", response_model=OkResponse)
async def api_observed_patterns_dismiss(pattern_id: int, user_id: int = Depends(current_user_id)):
    await dismiss_observed_suggestion(user_id, pattern_id)
    return OkResponse(ok=True)


@router.post("/api/observed-patterns/{pattern_id}/ignore", response_model=OkResponse)
async def api_observed_patterns_ignore(pattern_id: int, user_id: int = Depends(current_user_id)):
    try:
        await suppress_observed_suggestion(user_id, pattern_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")
    return OkResponse(ok=True)
