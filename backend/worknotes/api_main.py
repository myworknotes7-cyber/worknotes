from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from worknotes.core.settings import settings
from worknotes.db.init_db import init_db
from worknotes.services.file_source import build_file_source
from worknotes.api.routers import (
    system as system_router,
    auth as auth_router,
    dev as dev_router,
    docs as docs_router,
    folders as folders_router,
    inbox as inbox_router,
    notes as notes_router,
    tags as tags_router,
    rules as rules_router,
    patterns as patterns_router,
    billing as billing_router,
)

app = FastAPI(title="WorkNotes API", version="0.4.0")


@app.on_event("startup")
async def _startup():
    # Schema is expected to be migrated via Alembic before startup.
    await init_db()
    try:
        app.state.file_source = build_file_source()
    except Exception as e:
        app.state.file_source_error = str(e)


origins = [o.strip() for o in (settings.cors_allow_origins or "").split(",") if o.strip()]
if settings.dev_mode:
    origins += ["http://localhost:5173", "http://127.0.0.1:5173"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or (["*"] if settings.dev_mode else []),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(system_router.router)
app.include_router(auth_router.router)
app.include_router(dev_router.router)
app.include_router(docs_router.router)
app.include_router(folders_router.router)
app.include_router(inbox_router.router)
app.include_router(notes_router.router)
app.include_router(tags_router.router)
app.include_router(rules_router.router)
app.include_router(patterns_router.router)
app.include_router(billing_router.router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("worknotes.api_main:app", host="0.0.0.0", port=8000, reload=False)
