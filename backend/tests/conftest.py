import asyncio
import importlib
import os
import tempfile
from pathlib import Path
from urllib.parse import urlparse, unquote

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

_BASE_DB_DIR = Path(tempfile.mkdtemp(prefix="worknotes_pytest_"))
_BASE_DB_URL = f"sqlite+aiosqlite:///{(_BASE_DB_DIR / 'test.db').as_posix()}"


def _temp_db_url(tmp_path: Path) -> str:
    return f"sqlite+aiosqlite:///{(tmp_path / 'test.db').as_posix()}"


def _sqlite_path_from_url(url: str) -> Path | None:
    if not url.lower().startswith("sqlite"):
        return None
    parsed = urlparse(url)
    raw_path = unquote(parsed.path or "")
    if raw_path.startswith("/") and len(raw_path) > 2 and raw_path[2] == ":":
        raw_path = raw_path.lstrip("/")
    if not raw_path:
        return None
    return Path(raw_path)


def _should_override_db_url(url: str) -> bool:
    path = _sqlite_path_from_url(url)
    if not path:
        return False
    normalized = path.as_posix()
    if normalized.startswith("/data/") or normalized == "/data":
        return True
    candidate = path if path.is_absolute() else (Path.cwd() / path).resolve()
    return not candidate.exists()


def _pick_db_url(tmp_path: Path) -> str:
    use_external = os.getenv("USE_EXTERNAL_DB_FOR_TESTS") == "1"
    if not use_external:
        return _temp_db_url(tmp_path)
    external = (os.getenv("DATABASE_URL") or "").strip()
    if not external or _should_override_db_url(external):
        return _temp_db_url(tmp_path)
    return external


def _initial_db_url() -> str:
    use_external = os.getenv("USE_EXTERNAL_DB_FOR_TESTS") == "1"
    external = (os.getenv("DATABASE_URL") or "").strip()
    if use_external and external and not _should_override_db_url(external):
        return external
    return _BASE_DB_URL


def _run_migrations(db_url: str) -> None:
    from alembic import command
    from alembic.config import Config

    backend_root = Path(__file__).resolve().parents[1]
    config_path = backend_root / "alembic.ini"
    cfg = Config(str(config_path))
    cfg.set_main_option("script_location", str(backend_root / "alembic"))
    cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(cfg, "head")


os.environ["DATABASE_URL"] = _initial_db_url()
os.environ["DISABLE_FTS"] = "1"
os.environ.setdefault("CELERY_ALWAYS_EAGER", "1")
os.environ.setdefault("CELERY_SKIP_PROCESSING", "0")
os.environ.setdefault("TG_MOCK_DIR", str(Path(__file__).resolve().parents[1] / "data" / "tg_mock"))


def pytest_collection_modifyitems(config, items):
    if os.getenv("RUN_TELEGRAM_TESTS") == "1":
        return
    skip = pytest.mark.skip(reason="Telegram integration tests are disabled in this repo")
    for item in items:
        path = str(item.fspath).lower()
        if "telegram" in item.keywords or "telegram" in path:
            item.add_marker(skip)


@pytest.fixture()
def test_db_url(tmp_path) -> str:
    url = _pick_db_url(tmp_path)
    os.environ["DATABASE_URL"] = url
    return url


@pytest.fixture(autouse=True)
def isolate_db(request, test_db_url):
    path = str(getattr(request.node, "fspath", "")).lower()
    if path.endswith("test_autosort_engine.py") or path.endswith("test_autosort_preview_modes.py"):
        yield
        return
    async def _setup():
        import worknotes.db.models as models_module
        import worknotes.db.session as session_module
        import worknotes.db.init_db as init_db_module
        from sqlalchemy.ext.asyncio import create_async_engine
        from sqlalchemy import text
        if os.getenv("PYTEST_DEBUG_DB") == "1":
            print("DB setup start", test_db_url, flush=True)
        # Ensure init_db uses the same engine as test setup.
        if str(session_module.engine.url) != test_db_url:
            await session_module.engine.dispose()
            new_engine = create_async_engine(
                test_db_url,
                pool_pre_ping=True,
                connect_args=session_module._connect_args,
            )
            session_module.engine = new_engine
            session_module.SessionLocal.configure(bind=new_engine)
        init_db_module.engine = session_module.engine

        async with session_module.engine.begin() as conn:
            await conn.run_sync(models_module.Base.metadata.drop_all)

        await asyncio.to_thread(_run_migrations, test_db_url)
        async with session_module.engine.begin() as conn:
            res = await conn.execute(
                text("SELECT name FROM sqlite_master WHERE type='table' AND name='notes'")
            )
            if res.scalar_one_or_none() is None:
                raise RuntimeError("DB schema missing. Run `alembic upgrade head` before running tests.")

        if os.getenv("PYTEST_DEBUG_DB") == "1":
            print("DB init_db start", flush=True)
        await init_db_module.init_db()
        if os.getenv("PYTEST_DEBUG_DB") == "1":
            print("DB setup done", flush=True)

    asyncio.run(_setup())
    yield


@pytest.fixture()
def app(test_db_url, isolate_db):
    os.environ["DATABASE_URL"] = test_db_url
    os.environ["BOT_TOKEN"] = "test-bot-token"
    os.environ["JWT_SECRET"] = "test-jwt-secret"
    os.environ["JWT_TTL_SECONDS"] = "3600"
    os.environ["DEV_MODE"] = "true"
    os.environ["PRO_BYPASS"] = "1"

    import worknotes.core.settings as settings_module
    importlib.reload(settings_module)
    import worknotes.db.init_db as init_db_module
    importlib.reload(init_db_module)
    import worknotes.db.session as session_module
    import worknotes.services.user_service as user_service_module
    importlib.reload(user_service_module)
    import worknotes.services.domain_service as domain_service_module
    importlib.reload(domain_service_module)
    import worknotes.services.note_service as note_service_module
    importlib.reload(note_service_module)
    import worknotes.services.billing_service as billing_service_module
    importlib.reload(billing_service_module)
    import worknotes.services.file_source as file_source_module
    importlib.reload(file_source_module)
    import worknotes.services.pdf_cache as pdf_cache_module
    importlib.reload(pdf_cache_module)
    import worknotes.api_main as api_main_module
    importlib.reload(api_main_module)

    asyncio.run(init_db_module.init_db())
    app = api_main_module.app
    yield app
    asyncio.run(session_module.engine.dispose())


@pytest_asyncio.fixture
async def client(app):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def async_client(client):
    yield client
