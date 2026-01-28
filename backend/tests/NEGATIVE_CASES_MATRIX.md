# Negative cases matrix (user notes/folders)

## Folders
- POST /api/user-folders: duplicate name for same user -> 409 (or 400; choose and keep consistent)
- POST /api/user-folders: empty/whitespace name -> 400
- POST /api/user-folders: name too long (if limit exists) -> 400
- PATCH /api/user-folders/{id}: rename to existing name -> 409
- PATCH /api/user-folders/{id}: ????? ????? -> 404/403 (consistent)
- PATCH /api/user-folders/{id}: not found -> 404
- DELETE /api/user-folders/{id}: ????? ????? -> 404/403 (consistent)
- DELETE /api/user-folders/{id}: not found -> 404

## User docs
- POST /api/user-docs: format not in {md, txt} -> 400
- POST /api/user-docs: folder_id points to ?????/?????????????? ????? -> 404/403
- PATCH /api/user-docs/{id}: ????? doc -> 404/403
- PATCH /api/user-docs/{id}: doc is not user-created (tg_file_id != NULL) -> 404/400
- PATCH /api/user-docs/{id}: doc.kind != text -> 404/400
- PATCH /api/user-docs/{id}: folder_id invalid/????? -> 404/403
- DELETE /api/user-docs/{id}: ????? doc -> 404/403
- DELETE /api/user-docs/{id}: doc is not user-created -> 404/400
- DELETE /api/user-docs/{id}: doc.kind != text -> 404/400
- GET /api/user-docs: folder_id invalid (non-int/negative) -> 400
- GET /api/user-docs: folder_id ????? ????? -> 404/403 (if you choose to guard)

## Content endpoints (existing)
- PUT /api/docs/{id}/content: non-user doc (tg_file_id != NULL) -> 404/400 (consistent with policy)
- PUT /api/docs/{id}/content: version mismatch -> 409
- PUT /api/docs/{id}/content: both version + content_version and they differ -> 409 ALIAS_VERSION_CONFLICT
- PUT /api/docs/{id}/content: content too large -> 413
