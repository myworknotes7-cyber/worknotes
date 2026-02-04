from fastapi import APIRouter, Depends, HTTPException

from worknotes.api.deps import current_user_id
from worknotes.schemas import (
    UserFoldersResponse, UserFolderOut, CreateFolderBody, RenameFolderBody, DeleteFolderResponse,
    NoteFoldersResponse, NoteFolderOut, CreateNoteFolderBody, PatchNoteFolderBody, NoteFolderDeleteResponse,
)
from worknotes.services.user_text_docs_service import (
    list_folders as list_user_doc_folders,
    create_folder as create_user_doc_folder,
    rename_folder as rename_user_doc_folder,
    delete_folder as delete_user_doc_folder,
)
from worknotes.services.note_folder_service import (
    list_folders as list_note_folders,
    create_folder as create_note_folder,
    patch_folder as patch_note_folder,
    delete_folder as delete_note_folder,
    count_folders as count_note_folders,
    FREE_MAX_FOLDERS,
)
from worknotes.services.billing_service import is_pro

router = APIRouter()


@router.get("/api/user-folders", response_model=UserFoldersResponse)
async def api_user_folders(user_id: int = Depends(current_user_id)):
    folders = await list_user_doc_folders(user_id)
    return UserFoldersResponse(
        items=[
            UserFolderOut(id=f.id, name=f.name, sort_order=f.sort_order)
            for f in folders
        ]
    )


@router.post("/api/user-folders", response_model=UserFolderOut)
async def api_user_folders_create(
    body: CreateFolderBody,
    user_id: int = Depends(current_user_id),
):
    try:
        folder = await create_user_doc_folder(user_id, body.name)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        if detail == "FOLDER_NAME_EMPTY":
            raise HTTPException(status_code=400, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return UserFolderOut(id=folder.id, name=folder.name, sort_order=folder.sort_order)


@router.patch("/api/user-folders/{folder_id}", response_model=UserFolderOut)
async def api_user_folders_rename(
    folder_id: int,
    body: RenameFolderBody,
    user_id: int = Depends(current_user_id),
):
    try:
        folder = await rename_user_doc_folder(user_id, folder_id, body.name)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        if detail == "FOLDER_NAME_EMPTY":
            raise HTTPException(status_code=400, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return UserFolderOut(id=folder.id, name=folder.name, sort_order=folder.sort_order)


@router.delete("/api/user-folders/{folder_id}", response_model=DeleteFolderResponse)
async def api_user_folders_delete(
    folder_id: int,
    user_id: int = Depends(current_user_id),
):
    try:
        unassigned = await delete_user_doc_folder(user_id, folder_id)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return DeleteFolderResponse(ok=True, unassigned_docs=unassigned)


@router.get("/api/folders", response_model=NoteFoldersResponse)
async def api_note_folders(user_id: int = Depends(current_user_id)):
    folders = await list_note_folders(user_id)
    return NoteFoldersResponse(
        items=[
            NoteFolderOut(
                id=f.id,
                name=f.name,
                matcher_type=f.matcher_type,  # type: ignore
                matcher_value=f.matcher_value,
                created_at=f.created_at.isoformat(),
            )
            for f in folders
        ]
    )


@router.post("/api/folders", response_model=NoteFolderOut)
async def api_note_folders_create(
    body: CreateNoteFolderBody,
    user_id: int = Depends(current_user_id),
):
    user_is_pro = await is_pro(user_id)
    if not user_is_pro:
        count = await count_note_folders(user_id)
        if count >= FREE_MAX_FOLDERS:
            raise HTTPException(status_code=403, detail="FREE_FOLDER_LIMIT")
    try:
        folder = await create_note_folder(user_id, body.name, body.matcher_type, body.matcher_value)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return NoteFolderOut(
        id=folder.id,
        name=folder.name,
        matcher_type=folder.matcher_type,  # type: ignore
        matcher_value=folder.matcher_value,
        created_at=folder.created_at.isoformat(),
    )


@router.patch("/api/folders/{folder_id}", response_model=NoteFolderOut)
async def api_note_folders_patch(
    folder_id: int,
    body: PatchNoteFolderBody,
    user_id: int = Depends(current_user_id),
):
    try:
        folder = await patch_note_folder(
            user_id,
            folder_id,
            name=body.name,
            matcher_type=body.matcher_type,
            matcher_value=body.matcher_value,
        )
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NAME_TAKEN":
            raise HTTPException(status_code=409, detail=detail)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return NoteFolderOut(
        id=folder.id,
        name=folder.name,
        matcher_type=folder.matcher_type,  # type: ignore
        matcher_value=folder.matcher_value,
        created_at=folder.created_at.isoformat(),
    )


@router.delete("/api/folders/{folder_id}", response_model=NoteFolderDeleteResponse)
async def api_note_folders_delete(
    folder_id: int,
    user_id: int = Depends(current_user_id),
):
    try:
        unassigned = await delete_note_folder(user_id, folder_id)
    except ValueError as e:
        detail = str(e)
        if detail == "FOLDER_NOT_FOUND":
            raise HTTPException(status_code=404, detail=detail)
        raise HTTPException(status_code=400, detail=detail)
    return NoteFolderDeleteResponse(ok=True, unassigned_notes=unassigned)
