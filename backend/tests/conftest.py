import asyncio
import importlib
import os
import tempfile
from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

_pytest_db_dir = Path(tempfile.mkdtemp(prefix="worknotes_pytest_"))
_pytest_db_path = _pytest_db_dir / "test.db"
_pytest_db_url = f"sqlite+aiosqlite:///{_pytest_db_path.as_posix()}"
os.environ.setdefault("DATABASE_URL", _pytest_db_url)

def pytest_collection_modifyitems(config, items):
    if os.getenv("RUN_TELEGRAM_TESTS") == "1":
        return
    skip = pytest.mark.skip(reason="Telegram integration tests are disabled in this repo")
    for item in items:
        path = str(item.fspath).lower()
        if "telegram" in item.keywords or "telegram" in path:
            item.add_marker(skip)


@pytest.fixture(scope="session")
def test_db_url() -> str:
    return os.environ["DATABASE_URL"]


@pytest.fixture(scope="session")
def app(test_db_url):
    os.environ["DATABASE_URL"] = test_db_url
    os.environ["BOT_TOKEN"] = "test-bot-token"
    os.environ["JWT_SECRET"] = "test-jwt-secret"
    os.environ["JWT_TTL_SECONDS"] = "3600"
    os.environ["DEV_MODE"] = "true"

    import worknotes.core.settings as settings_module
    importlib.reload(settings_module)
    import worknotes.db.session as session_module
    importlib.reload(session_module)
    import worknotes.db.init_db as init_db_module
    importlib.reload(init_db_module)
    import worknotes.services.user_service as user_service_module
    importlib.reload(user_service_module)
    import worknotes.services.domain_service as domain_service_module
    importlib.reload(domain_service_module)
    import worknotes.services.note_service as note_service_module
    importlib.reload(note_service_module)
    import worknotes.services.billing_service as billing_service_module
    importlib.reload(billing_service_module)
    import worknotes.api_main as api_main_module
    importlib.reload(api_main_module)

    asyncio.run(init_db_module.init_db())
    return api_main_module.app


@pytest_asyncio.fixture
async def client(app):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def async_client(client):
    yield client
